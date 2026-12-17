// Bundle the corresponding sources of the isolated, modified AGPL preview.
// Only files tracked by the pinned public upstream and the listed additions are included.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { zipSync, strToU8 } from 'fflate'
const files = {}
const names = execFileSync('git', ['-C', '.upstream', 'ls-tree', '-r', '--name-only', 'HEAD', 'app'], {
  encoding: 'utf8',
})
  .trim()
  .split('\n')
for (const name of [
  ...names,
  'LICENSE',
  'app/src/assets/inter.woff2',
  'app/src/assets/lora.woff2',
  'app/src/preview-key.ts',
  'app/src/boot/preview.ts',
]) {
  files[name] = readFileSync('.upstream/' + name)
}
for (const font of ['inter', 'lora'])
  files['license-' + font + '.txt'] = readFileSync('node_modules/@fontsource-variable/' + font + '/LICENSE')
for (const flavor of ['komunitin', 'ces']) {
  files['quasar.' + flavor + '.ts'] = strToU8(
    files['app/quasar.config.ts'].toString().replace('/ces/', '/' + flavor + '/'),
  )
  files['index.' + flavor + '.html'] = strToU8(
    files['app/index.html'].toString().replaceAll('/ces/', '/' + flavor + '/'),
  )
}
files['app/.env'] = strToU8(
  files['app/.env.test']
    .toString()
    .replace('FLAVOR=komunitin', '')
    .replaceAll('http://localhost:8080', 'https://preview.invalid') +
    '\nFEAT_GTM=false\nFEAT_MATOMO=false\n',
)
files['PREVIEW.md'] = strToU8(`# Komunitin preview

Based on https://github.com/community-exchange-network/komunitin at ${execFileSync('git', ['-C', '.upstream', 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()}.
Modified for Komunitin Translate. The SPA uses in-memory routing, demo-only data, local fonts and a postMessage translation bridge. Distributed under AGPL v3. See LICENSE.

With Node 24 and pnpm 10, choose ces or komunitin for FLAVOR and run from this directory.

    export FLAVOR=komunitin
    cp quasar.$FLAVOR.ts app/quasar.config.ts
    cp index.$FLAVOR.html app/index.html
    cd app
    pnpm install --frozen-lockfile
    pnpm exec quasar build -m spa

Serve dist/spa at /$FLAVOR/ on the same origin as the parent editor. Demo photography is served separately at /sample/ with filenames matching the image IDs in app/src/boot/preview.ts. Original photos are available at https://images.unsplash.com/photo- followed by the corresponding ID.
`)
writeFileSync('public/preview-source.zip', zipSync(files))
