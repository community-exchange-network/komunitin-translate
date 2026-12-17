// One-time GitHub App registration through the GitHub manifest exchange.
// The signing key and client secret never pass through the browser.
import http from 'node:http'
import { randomBytes, createPrivateKey } from 'node:crypto'
import { writeFileSync, mkdirSync, existsSync } from 'node:fs'

const origin = 'http://127.0.0.1:9694'
const url = 'https://translate.komunitin.org'
const manifest = {
  name: 'Komunitin Translate',
  url,
  // Translators outside the owning organization must be able to authorize the app.
  public: true,
  redirect_url: origin + '/created',
  callback_urls: [url + '/api/callback'],
  hook_attributes: { url: url + '/api/hook', active: false },
  default_permissions: { contents: 'write', pull_requests: 'write' },
  description: 'Open and update shared translation pull requests from Komunitin Translate.',
}
const state = randomBytes(32).toString('hex')
const action =
  'https://github.com/organizations/community-exchange-network/settings/apps/new?state=' + state
mkdirSync('.local', { recursive: true, mode: 0o700 })
const file = '.local/github.json'
if (existsSync(file)) throw Error('Already registered')
http
  .createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Content-Type', 'text/html')
    if (req.headers.host !== new URL(origin).host) {
      res.writeHead(403)
      return res.end()
    }
    const u = new URL(req.url, origin)
    if (u.pathname === '/')
      return res.end(
        `<form action="${action}" method="post"><input type="hidden" name="manifest" value='${JSON.stringify(manifest)}'><button>Register Komunitin Translate with GitHub</button></form>`,
      )
    if (u.pathname !== '/created' || u.searchParams.get('state') !== state) {
      res.writeHead(400)
      return res.end()
    }
    const resp = await fetch(
      'https://api.github.com/app-manifests/' +
        encodeURIComponent(u.searchParams.get('code')) +
        '/conversions',
      { method: 'POST', headers: { 'User-Agent': 'Komunitin-Translate' } },
    )
    if (!resp.ok) return res.end('Exchange error ' + resp.status)
    const app = await resp.json()
    writeFileSync(
      file,
      JSON.stringify({
        GH_CLIENT_ID: app.client_id,
        GH_SECRET: app.client_secret,
        GH_KEY: createPrivateKey(app.pem).export({ format: 'der', type: 'pkcs8' }).toString('base64'),
        SESSION_KEY: randomBytes(32).toString('hex'),
      }),
      { mode: 0o600, flag: 'wx' },
    )
    console.log('Registered', app.html_url)
    res.end(`<a href="${app.html_url}/installations/new">Install on Komunitin</a>`)
  })
  .listen(9694, '127.0.0.1', () => console.log(origin))
