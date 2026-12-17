import { writeFileSync } from 'node:fs'
import catalog from '../src/catalog.json' with { type: 'json' }
import normal from '../src/visible.json' with { type: 'json' }
import ces from '../src/visible-ces.json' with { type: 'json' }

const repo = 'https://github.com/community-exchange-network/komunitin'
const tree = repo + '/blob/' + catalog.version + '/app/'
const parts = {
  index: 'Index',
  admin: 'Admin',
  topup: 'Contributions',
  ces: 'CES Index',
  cesAdmin: 'CES Admin',
}
const ids = Object.keys(catalog.languages['en-us'])
const routes = catalog.screens.filter((name) => !['Nfc', 'Pay'].includes(name))
const entries = ids.map((id) => {
  const [part, key] = id.split('.')
  const flavor = part.startsWith('ces')
  const { refs, screens } = catalog.uses[key]
  const observed = (flavor ? ces : normal)[key]?.filter((s) => routes.includes(s)) ?? []
  const linked = screens.filter((s) => !['Pay', 'Nfc'].includes(s) && !(flavor && s.includes('Topup')))
  const status = observed.length ? 'seen' : linked.length ? 'linked' : 'unmatched'
  return { id, part, refs, status }
})
const stats = (rows) =>
  [
    rows.length,
    ...['seen', 'linked', 'unmatched'].map((status) => rows.filter((r) => r.status === status).length),
  ].join(' | ')
function reference({ file, line }) {
  const path = file.startsWith('../') ? file.slice(3) : 'src/' + file
  return '[' + file + ' line ' + line + '](' + tree + path + '#L' + line + ')'
}
const lines = [
  '# Translation screen coverage',
  '',
  'Komunitin revision [' +
    catalog.version.slice(0, 10) +
    '](' +
    repo +
    '/tree/' +
    catalog.version +
    '). The scan covers ' +
    routes.length +
    ' route screens across Komunitin and CES. Redirects and superadmin tools are excluded.',
  '',
  '| File | Entries | Observed | Linked only | No screen |',
  '| --- | ---: | ---: | ---: | ---: |',
  ...Object.entries(parts).map(
    ([id, name]) => '| ' + name + ' | ' + stats(entries.filter((r) => r.part === id)) + ' |',
  ),
  '| All | ' + stats(entries) + ' |',
  '',
  'An observed entry appeared in at least one sampled state of its flavor. A linked entry has a route, menu or notification context from the source analysis. The data does not establish that every runtime state has been exercised. The editor lists the individual screens and code references.',
  '',
  '## Entries without a linked screen',
  '',
  'Check for dynamic key construction, inactive components and retired features before removing any string. Baseline and CES entries count separately even when they use the same key.',
  '',
  '| Translation key | Evidence |',
  '| --- | --- |',
  ...entries
    .filter((r) => r.status === 'unmatched')
    .map(
      ({ id, refs }) =>
        '| `' + id + '` | ' + (refs.map(reference).join(', ') || 'No static reference found') + ' |',
    ),
  '',
  'Regenerate with `npm run coverage` after refreshing the catalogs and the two screen scans.',
  '',
]
writeFileSync('SCREEN-COVERAGE.md', lines.join('\n'))
