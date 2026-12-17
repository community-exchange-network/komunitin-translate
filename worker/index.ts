import { DurableObject } from 'cloudflare:workers'
import { Problem, base64, githubUser, installation, snapshot, publish } from './github'
import { translate } from './ai'
import { source, supported, type Snapshot, type Patch, type Messages } from '../src/shared'
export interface Env {
  GH_KEY: string
  GH_CLIENT_ID: string
  GH_INSTALLATION: string
  GH_SECRET: string
  SESSION_KEY: string
  OPENAI_API_KEY: string
  OPENAI_MODEL: string
  ROOMS: DurableObjectNamespace<Room>
}
type User = { login: string; id: number; expires: number }
const enc = new TextEncoder()
const cookie = (r: Request, k: string) =>
  r.headers
    .get('Cookie')
    ?.split('; ')
    .find((s) => s.startsWith(k + '='))
    ?.slice(k.length + 1)
const setCookie = (k: string, v: string, age: number) =>
  k + '=' + v + '; Max-Age=' + age + '; Secure; HttpOnly; SameSite=Lax; Path=/'
const redirect = (location: string, cookies: string[]) => {
  const headers = new Headers({ location, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
  cookies.forEach((c) => headers.append('Set-Cookie', c))
  return new Response(null, { status: 302, headers })
}
const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  })
async function hmac(env: Env, s: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(env.SESSION_KEY),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return base64(await crypto.subtle.sign('HMAC', key, enc.encode(s)))
}
async function session(req: Request, env: Env) {
  const [s, sig] = cookie(req, '__Host-kt')?.split('.') ?? []
  if (!s || !sig || !env.SESSION_KEY || sig !== (await hmac(env, s))) return
  const user: User = JSON.parse(atob(s))
  if (user.expires > Date.now()) return user
}
async function login(req: Request, env: Env, url: URL) {
  if (!env.GH_CLIENT_ID || !env.SESSION_KEY)
    throw new Problem(503, 'GitHub sign-in has not been configured.')
  const callback = url.origin + '/api/callback'
  if (url.pathname === '/api/login') {
    const state = crypto.randomUUID()
    const verifier = base64(crypto.getRandomValues(new Uint8Array(48)).buffer)
    const params = new URLSearchParams({
      client_id: env.GH_CLIENT_ID,
      redirect_uri: callback,
      state,
      code_challenge: base64(await crypto.subtle.digest('SHA-256', enc.encode(verifier))),
      code_challenge_method: 'S256',
    })
    return redirect('https://github.com/login/oauth/authorize?' + params, [
      setCookie('__Host-kt_oauth', state + '.' + verifier, 600),
    ])
  }
  const [state, verifier] = cookie(req, '__Host-kt_oauth')?.split('.') ?? []
  const code = url.searchParams.get('code')
  const clear = setCookie('__Host-kt_oauth', '', 0)
  if (!state || !verifier || state !== url.searchParams.get('state') || !code)
    return redirect('/?auth=cancelled', [clear])
  const exchange = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json' },
    body: new URLSearchParams({
      client_id: env.GH_CLIENT_ID,
      client_secret: env.GH_SECRET,
      redirect_uri: callback,
      code,
      code_verifier: verifier,
    }),
  })
  const { access_token } = (await exchange.json()) as { access_token: string }
  if (!access_token) return redirect('/?auth=failed', [clear])
  const { login, id } = await githubUser(access_token)
  const age = 7 * 86400
  const data = btoa(JSON.stringify({ login, id, expires: Date.now() + age * 1000 }))
  return redirect('/', [clear, setCookie('__Host-kt', data + '.' + (await hmac(env, data)), age)])
}

// A singleton per language serializes publication across Worker instances.
export class Room extends DurableObject<Env> {
  cache?: { time: number; state: Snapshot }
  private tail: Promise<unknown> = Promise.resolve()
  async limited(cost: number, limit: number) {
    const today = new Date().toISOString().slice(0, 10)
    const count = await this.ctx.storage.get<{ date: string; n: number }>('limit')
    const n = (count?.date === today ? count.n : 0) + cost
    if (n > limit) return true
    await this.ctx.storage.put('limit', { date: today, n })
    return false
  }
  async sync(lang: string, force: boolean, patch?: Patch, user?: string) {
    const work = this.tail.then(async () => {
      if (!patch && !force && this.cache && Date.now() - this.cache.time < 45000)
        return { state: this.cache.state }
      try {
        const token = await installation(this.env)
        const result = patch
          ? await publish(lang, patch, user!, token)
          : { state: (await snapshot(lang, token)).state }
        this.cache = { state: result.state, time: Date.now() }
        return result
      } catch (e) {
        if (e instanceof Problem) return { error: e.message, status: e.status }
        console.error('Repository error', e instanceof Error ? e.name : 'unknown')
        return { error: 'Cannot read the translation branch. Your local edits are safe.', status: 502 }
      }
    })
    this.tail = work.catch(() => {})
    return work
  }
}
async function handle(req: Request, env: Env) {
  const url = new URL(req.url)
  const path = url.pathname
  if (req.method === 'GET' && ['/api/login', '/api/callback'].includes(path)) return login(req, env, url)
  const user = await session(req, env)
  if (req.method === 'GET' && path === '/api/session')
    return json({ user: user ? { id: user.id, login: user.login } : null })
  if (
    req.method !== 'POST' ||
    req.headers.get('Origin') !== url.origin ||
    req.headers.get('Content-Type') !== 'application/json'
  )
    throw new Problem(403, 'Invalid request origin.')
  if (path === '/api/logout')
    return new Response('{}', { headers: { 'Set-Cookie': setCookie('__Host-kt', '', 0) } })
  if (!user) throw new Problem(401, 'Sign in with GitHub to continue.')
  if (Number(req.headers.get('content-length') ?? Infinity) > 400000)
    throw new Problem(413, 'Request too large.')
  const data = (await req.json()) as {
    lang: string
    patch: Patch
    force: boolean
    keys: string[]
    options: boolean
    context: Messages
  }
  const { lang, keys, options, context } = data
  if (!supported(lang)) throw new Problem(400, 'Unsupported language code.')
  const room = (key: string) => env.ROOMS.get(env.ROOMS.idFromName(key))
  if (path === '/api/ai') {
    if (
      !Array.isArray(keys) ||
      !keys.length ||
      keys.length > (options ? 1 : 24) ||
      !keys.every((k) => typeof k === 'string' && Object.hasOwn(source, k)) ||
      !context ||
      Object.keys(context).length > 45 ||
      Object.entries(context).some(
        ([k, v]) => !Object.hasOwn(source, k) || typeof v !== 'string' || v.length > 3000,
      ) ||
      JSON.stringify(context).length > 9000
    )
      throw new Problem(400, 'Invalid translation request.')
    const cost = Math.max(4, keys.length)
    if ((await room('ai-' + user.id).limited(cost, 2200)) || (await room('daily-ai').limited(cost, 20000)))
      throw new Problem(429, 'Daily AI translation limit reached. Try again tomorrow.')
    return json({ translations: await translate(env, lang, keys, options, context) })
  }
  if (path === '/api/catalog' || path === '/api/publish') {
    const write = path === '/api/publish'
    if (write && !data.patch) throw new Problem(400, 'Missing translations.')
    if (await room('github-' + user.id).limited(write ? 100 : 1, 4000))
      throw new Problem(429, 'Daily GitHub request limit reached.')
    const result = await room('lang-' + lang).sync(
      lang,
      !!data.force,
      write ? data.patch : undefined,
      user.login,
    )
    return json(result, 'status' in result ? result.status : 200)
  }
  throw new Problem(404, 'Unknown API request.')
}
export default {
  async fetch(req: Request, env: Env) {
    try {
      return await handle(req, env)
    } catch (e) {
      if (e instanceof Problem) return json({ error: e.message }, e.status)
      console.error('Request failed', e instanceof Error ? e.name : 'unknown')
      return json({ error: 'Request failed. Your local changes are safe.' }, 500)
    }
  },
}
