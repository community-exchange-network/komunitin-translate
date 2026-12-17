import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { stripTypeScriptTypes } from 'node:module'
import { execFileSync } from 'node:child_process'
const root = '.upstream/app/src/'
// Use the original lines for source links, even after instrumenting a local preview.
const changed = execFileSync('git', ['-C', '.upstream', 'diff', '--name-only', 'HEAD', '--', 'app/src'], {
  encoding: 'utf8',
})
  .trim()
  .split('\n')
  .filter(Boolean)
const original = new Map(
  changed
    .filter((f) => /\.(ts|vue)$/.test(f))
    .map((f) => [
      f.slice(8),
      execFileSync('git', ['-C', '.upstream', 'show', 'HEAD:' + f], { encoding: 'utf8' }),
    ]),
)
const read = (p) => original.get(p) ?? readFileSync(root + p, 'utf8')
const write = (p, data) => writeFileSync(p, JSON.stringify(data, null, 2) + '\n')
const languages = {}
const files = {
  index: 'index',
  admin: 'admin',
  topup: 'topup',
  ces: 'flavors/ces/index',
  cesAdmin: 'flavors/ces/admin',
}
for (const lang of ['en-us', 'ca', 'es', 'fr', 'it']) {
  const strings = {}
  for (const [id, path] of Object.entries(files)) {
    const file = 'i18n/' + join(dirname(path), lang, path.split('/').pop() + '.json')
    if (existsSync(root + file))
      for (const [k, v] of Object.entries(JSON.parse(read(file)))) strings[id + '.' + k] = v
  }
  languages[lang] = strings
}
const source = languages['en-us']
const keys = new Set(Object.keys(source).map((id) => id.split('.')[1]))
const refs = {},
  graph = {}
function record(key, file, line) {
  if (keys.has(key))
    (refs[key] ??= []).push({
      file,
      line: line + 1,
      text: read(file).split('\n')[line].trim().slice(0, 200),
    })
}
const list = [...readdirSync(root, { recursive: true }), '../src-pwa/register-sw.ts'].filter(
  (p) => /\.(ts|vue)$/.test(p) && !/(?:__tests__|server\/|i18n\/|router\/|boot\/preview)/.test(p),
)
for (const file of list) {
  const code = read(file)
  const deps = (graph[file] = new Set())
  for (const [, path] of code.matchAll(/(?:\bfrom\s*|import\s*\(\s*)['"]([@.][^'"]+)['"]/g)) {
    const target = path.startsWith('@/') ? path.slice(2) : join(dirname(file), path)
    const mod = [target, target + '.ts', target + '/index.ts'].find((p) => list.includes(p))
    if (mod && !mod.startsWith('store/')) deps.add(mod)
  }
  let settings = false
  const lines = code.split('\n')
  for (const [i, line] of lines.entries()) {
    if (line.trim().startsWith('//')) continue
    for (const [, k] of line.matchAll(/(?:\bt\s*\(\s*|keypath=)['"]([\w-]+)['"]/g)) record(k, file, i)
    if (line.includes('const settingsKeys = [')) settings = true
    if (settings) {
      if (line.includes(']')) settings = false
      else record(line.match(/'([^']+)'/)?.[1], file, i)
    }
    if (file.endsWith('social-networks.ts') && lines[i + 1]?.includes('translateLabel: true'))
      record(line.match(/label: "(\w+)"/)?.[1], file, i)
    for (const [, k] of line.matchAll(/\bKErrorCode\.(\w+)/g)) record('Error' + k, file, i)
  }
}
// Evaluate only the pinned route declarations. Lazy component imports are never invoked.
const routeCode = stripTypeScriptTypes(read('router/routes.ts')).replaceAll(
  'import.meta.env.FEAT_TOPUP',
  "'true'",
)
const { default: routes } = await import(
  'data:text/javascript;base64,' + Buffer.from(routeCode).toString('base64')
)
const pages = {}
function walk(route, parents = []) {
  const p = route.component?.toString().match(/import\(['"]\.\.\/([^'"]+)/)?.[1]
  const branch = p ? [p, ...parents] : parents
  if (route.children) route.children.forEach((child) => walk(child, branch))
  else if (route.name && p && !p.includes('superadmin/') && route.name !== 'Logout') {
    const distance = (pages[route.name] = {})
    const visit = (file, n) => {
      if (distance[file] <= n) return
      distance[file] = n
      for (const child of graph[file] ?? []) {
        if (file.endsWith('ResourceCards.vue') && child.endsWith('Card.vue')) {
          if (child.endsWith('GroupCard.vue') !== (route.name === 'GroupList')) continue
          if (
            (child.endsWith('NeedCard.vue') && /Offer/.test(route.name)) ||
            (child.endsWith('OfferCard.vue') && /Need/.test(route.name))
          )
            continue
        }
        visit(child, n + 1)
      }
    }
    branch.forEach((f, i) => visit(f, f.startsWith('layouts/') ? 10 : i))
  }
}
routes.forEach((r) => walk(r))
const common = {
  '../src-pwa/register-sw.ts': 'Message',
  'components/MenuDrawer.vue': 'CommunityMenu',
  'components/ProfileBtnMenu.vue': 'ProfileMenu',
  'components/NotificationsMenuItem.vue': 'ProfileMenu',
  'pages/home/Logout.vue': 'Message',
}
const uses = {}
for (const key of keys) {
  const locations = refs[key] ?? []
  const screens = []
  const shared = new Set()
  for (const { file } of locations) if (common[file] && key !== 'profile') shared.add(common[file])
  for (const [name, dist] of Object.entries(pages)) {
    const score = Math.min(
      ...locations
        .filter((l) => {
          if (common[l.file] && key !== 'profile') return false
          if (l.file === 'layouts/Layout.vue') return false // bottom tabs only mount on root pages, covered by browser scan
          if (l.file === 'layouts/PageHeader.vue' && ['balance', 'menu', 'back'].includes(key)) return false
          return true
        })
        .map((l) => dist[l.file] ?? Infinity),
    )
    if (score < Infinity) screens.push({ name, score })
  }
  if (
    locations.some((r) =>
      ['boot/push-notifications.ts', 'plugins/NotifyTransactionState.ts'].includes(r.file),
    )
  )
    shared.add('Message')
  if (key.startsWith('Error')) {
    shared.add('Message')
    record(
      key,
      'KError.ts',
      read('KError.ts')
        .split('\n')
        .findIndex((line) => line.includes('return "Error"')),
    )
  }
  for (const name of shared) screens.push({ name, score: 4 })
  uses[key] = {
    screens: screens.sort((a, b) => a.score - b.score).map((s) => s.name),
    refs: refs[key] ?? [],
  }
}
const version = execFileSync('git', ['-C', '.upstream', 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
write('src/catalog.json', { version, languages, uses, screens: Object.keys(pages) })
write('src/source.json', source)
write('src/guides.json', { base: read('i18n/README.md'), ces: read('i18n/flavors/ces/README.md') })
console.log(
  Object.keys(pages).length,
  'screens',
  Object.keys(source).length,
  'strings',
  Object.keys(uses).length,
  'unique keys',
)
console.log('unreferenced:', [...keys].filter((k) => !uses[k].refs.length).join(', '))
console.log(
  'no screen:',
  [...keys].filter((k) => uses[k].refs.length && !uses[k].screens.length).join(', '),
)
