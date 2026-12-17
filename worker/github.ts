import {
  fileName,
  sections,
  source,
  invalid,
  languageName,
  type Patch,
  type Messages,
  type Snapshot,
} from '../src/shared'
import type { Env } from './index'
export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
const repo = 'community-exchange-network/komunitin'
const root = 'app/src/i18n/'
const encoder = new TextEncoder()
export const base64 = (b: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
const encoded = (obj: object) => base64(encoder.encode(JSON.stringify(obj)).buffer)
async function github(path: string, token: string, body?: object, method = body ? 'POST' : 'GET') {
  const res = await fetch('https://api.github.com/' + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + token,
      'User-Agent': 'Komunitin-Translate',
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) {
    console.error('GitHub', path.split('?')[0], res.status)
    throw new Problem(
      res.status === 422 ? 409 : 502,
      res.status === 422
        ? 'GitHub declined this update. Refresh the translation and retry.'
        : 'GitHub is unavailable (' + res.status + '). Your local edits are safe.',
    )
  }
  return res.json() as Promise<any>
}
export const githubUser = (token: string) => github('user', token)
let cached: { token: string; expires: number } | undefined
export async function installation(env: Env) {
  if (cached && cached.expires > Date.now() + 60000) return cached.token
  const now = Math.floor(Date.now() / 1000)
  const data =
    encoded({ alg: 'RS256', typ: 'JWT' }) +
    '.' +
    encoded({ iat: now - 60, exp: now + 480, iss: env.GH_CLIENT_ID })
  const algo = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }
  const key = await crypto.subtle.importKey(
    'pkcs8',
    Uint8Array.from(atob(env.GH_KEY), (c) => c.charCodeAt(0)),
    algo,
    false,
    ['sign'],
  )
  const jwt = data + '.' + base64(await crypto.subtle.sign(algo, key, encoder.encode(data)))
  const auth = await github('app/installations/' + env.GH_INSTALLATION + '/access_tokens', jwt, {
    repositories: ['komunitin'],
  })
  cached = { token: auth.token, expires: Date.parse(auth.expires_at) }
  return cached.token
}

export async function snapshot(lang: string, token: string) {
  const prefix = 'translate/' + lang + '/'
  let cursor: string | null = null
  let main = '',
    head = ''
  let pr: { headRefName: string; headRefOid: string; url: string; number: number } | undefined
  do {
    const branchInfo = await github('graphql', token, {
      query: `query($cursor:String) { repository(owner:"community-exchange-network", name:"komunitin"){
      defaultBranchRef{name target{oid}}
      pullRequests(first:100,after:$cursor,states:[OPEN]){pageInfo{endCursor hasNextPage} nodes{number url headRefName headRefOid isCrossRepository baseRefName}}
    }}`,
      variables: { cursor },
    })
    const info = branchInfo.data?.repository
    if (branchInfo.errors?.length || !info?.defaultBranchRef || !info.pullRequests)
      throw new Problem(502, 'Cannot read the repository branches.')
    main = info.defaultBranchRef.name
    pr = info.pullRequests.nodes.find(
      (r: any) =>
        r.isCrossRepository === false && r.baseRefName === main && r.headRefName.startsWith(prefix),
    )
    head = pr?.headRefOid ?? info.defaultBranchRef.target.oid
    cursor = info.pullRequests.pageInfo?.hasNextPage ? info.pullRequests.pageInfo.endCursor : null
  } while (!pr && cursor)
  const parts = Object.keys(sections)
  const paths = parts.map((p) => root + fileName(p, lang))
  const fields = paths.map(
    (path, i) => 'f' + i + ':object(expression:"' + head + ':' + path + '"){... on Blob{text}}',
  )
  const result = await github('graphql', token, {
    query: `query { repository(owner:"community-exchange-network", name:"komunitin"){${fields.join('\n')}} }`,
  })
  if (result.errors?.length || !result.data?.repository)
    throw new Problem(502, 'Could not load the translation files from GitHub.')
  const values: Messages = {}
  const files = parts.map((part, i) => {
    const text = result.data.repository['f' + i]?.text
    const data = JSON.parse(text ?? '{}')
    if (!data || Array.isArray(data) || typeof data !== 'object')
      throw new Problem(422, 'Unexpected file format in ' + paths[i])
    for (const [key, value] of Object.entries(data))
      if (typeof value === 'string') values[part + '.' + key] = value
    return { path: paths[i], part, text, data }
  })
  const state: Snapshot = {
    head,
    values,
    branch: pr?.headRefName ?? main,
    pr: pr ? { number: pr.number, url: pr.url } : undefined,
  }
  return { state, files, main, prefix }
}

export function verify(patch: Patch) {
  if (!patch || Array.isArray(patch) || !Object.keys(patch).length)
    throw new Problem(400, 'No changes to publish.')
  for (const [id, p] of Object.entries(patch)) {
    if (!Object.hasOwn(source, id) || typeof p?.base !== 'string' || typeof p.value !== 'string')
      throw new Problem(400, 'Invalid translation key or value.')
    const error = invalid(id, p.value)
    if (error) throw new Problem(400, id + ' · ' + error)
  }
}
export async function publish(lang: string, patch: Patch, user: string, token: string) {
  verify(patch)
  const { state, files, main, prefix } = await snapshot(lang, token)
  const changes = Object.entries(patch).filter(([id, p]) => p.value !== (state.values[id] ?? ''))
  const conflicts = changes.filter(([id, p]) => p.base !== (state.values[id] ?? '')).map(([id]) => id)
  if (conflicts.length) return { state, conflicts }
  if (!changes.length) return { state }
  const tree = []
  for (const file of files) {
    const edits = changes.filter(([id]) => id.startsWith(file.part + '.'))
    if (!edits.length) continue
    for (const [id, { value }] of edits) {
      const k = id.split('.')[1]
      if (value) file.data[k] = value
      else delete file.data[k]
    }
    const spaces = file.text?.match(/\n([ \t]+)"/)?.[1] ?? '  '
    const content =
      JSON.stringify(file.data, null, spaces) + (file.text && !file.text.endsWith('\n') ? '' : '\n')
    tree.push({ path: file.path, mode: '100644', type: 'blob', content })
  }
  const api = (path: string, body?: object, method?: string) =>
    github('repos/' + repo + '/' + path, token, body, method)
  const commit = await api('git/commits/' + state.head)
  const next = await api('git/trees', { base_tree: commit.tree.sha, tree })
  const label = languageName(lang) + ' (' + lang + ')'
  const created = await api('git/commits', {
    message: 'Translate ' + label + ' • ' + changes.length + ' strings by @' + user,
    parents: [state.head],
    tree: next.sha,
  })
  const branch = state.pr ? state.branch : prefix + created.sha.slice(0, 12)
  if (state.pr) {
    await api('git/refs/heads/' + branch, { sha: created.sha, force: false }, 'PATCH')
  } else {
    await api('git/refs', { ref: 'refs/heads/' + branch, sha: created.sha })
    const pr = await api('pulls', {
      base: main,
      head: branch,
      draft: true,
      title: 'Translate Komunitin into ' + label,
      body: 'Shared translation draft from https://translate.komunitin.org.\n\nContributors are credited in the commit history. Please check terminology, placeholders and completeness before merging. For a new locale, register its loaders in `app/src/i18n/index.ts` before release.',
    })
    state.pr = { url: pr.html_url, number: pr.number }
  }
  for (const [id, p] of changes) state.values[id] = p.value
  return { state: { ...state, branch, head: created.sha } }
}
