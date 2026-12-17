import { execFileSync as run } from 'node:child_process'
import { writeFileSync as write, cpSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'

const version = 'aac59817c9b0b13c816a0864660cf1953a51a60e'
const cwd = resolve('.upstream/app')
if (!existsSync(cwd)) {
  run('git', ['init', '.upstream'])
  run('git', [
    '-C',
    '.upstream',
    'fetch',
    '--depth=1',
    'https://github.com/community-exchange-network/komunitin.git',
    version,
  ])
  run('git', ['-C', '.upstream', 'checkout', 'FETCH_HEAD'])
}
if (run('git', ['rev-parse', 'HEAD'], { cwd, encoding: 'utf8' }).trim() !== version)
  throw Error('Refresh .upstream to match the pinned preview version')
if (!existsSync(cwd + '/node_modules'))
  run('pnpm', ['install', '--frozen-lockfile'], { cwd, stdio: 'inherit' })
const source = (path) => run('git', ['show', 'HEAD:app/' + path], { cwd, encoding: 'utf8' })
const patch = (path, modify) => write(cwd + '/' + path, modify(source(path)))
cpSync('scripts/bridge.ts', cwd + '/src/boot/preview.ts')
write(
  cwd + '/.env',
  source('.env.test')
    .replace('FLAVOR=komunitin', '')
    .replaceAll('http://localhost:8080', 'https://preview.invalid') +
    '\nFEAT_GTM=false\nFEAT_MATOMO=false\n',
)
patch('src/router/index.ts', (s) => s.replace('import.meta.env.QUASAR_SERVER', 'true'))
patch('src/boot/i18n.ts', (s) => s.replace('store.watch((_, getters)', 'return; store.watch((_, getters)'))
patch('src/server/index.ts', (s) =>
  s.replace('logging: true', 'logging: false').replace('300 : 0', '0 : 0'),
)
patch('src/server/NotificationsServer.ts', (s) =>
  s.replace('faker.image.avatar()', "'/sample/1494790108377-be9c29b29330.jpg'"),
)
// Select conditional UI states without submitting forms or touching external services.
write(
  cwd + '/src/preview-key.ts',
  "import { ref } from 'vue'\nexport const previewKey = ref('')\nexport const previewScreen = ref('')\n",
)
const interactive = (path, body, modify = (s) => s) =>
  patch('src/' + path + '.vue', (s) =>
    modify(s).replace(
      '</script>',
      `
import { previewKey } from '@/preview-key'
import { watch as watchPreview } from 'vue'
watchPreview(previewKey, key => { ${body} }, {immediate:true})
</script>`,
    ),
  )
interactive('pages/home/ForgotPassword', "emailSent.value = key.startsWith('resetLinkSent')")
interactive(
  'components/DialogFormBtn',
  "if(props.icon==='attach_file')showDialog.value=['importFileText','selectFile','selectFileHint','errorInRows'].includes(key)",
)
interactive(
  'pages/settings/DeleteMemberBtn',
  "confirmDialog.value=['deleteAccountConfirmation','deleteAccountEmailText','moveBalanceTo','moveBalanceToHint','setZeroBalance'].includes(key)",
)
interactive(
  'features/topup/TopupCard',
  "showDetails.value=['topupPaymentId','topupPaymentStatus'].includes(key)",
  (s) =>
    s.replaceAll(
      'switch (props.topup.attributes.status)',
      "switch (previewKey.value.startsWith('topupStatus') ? previewKey.value.slice(11).replace(/([a-z])([A-Z])/g,'$1_$2').toLowerCase() : props.topup.attributes.status)",
    ),
)
patch(
  'src/composables/transferStatus.ts',
  (s) =>
    "import {previewKey} from '@/preview-key'\n" +
    s.replace(
      'STATUS_MAP[toValue(status)]',
      'STATUS_MAP[Object.hasOwn(STATUS_MAP,previewKey.value)?previewKey.value:toValue(status)]',
    ),
)
patch(
  'src/composables/accountStatus.ts',
  (s) =>
    "import {previewKey} from '@/preview-key'\n" +
    s.replace(
      'STATUS_MAP[toValue(status)]',
      "STATUS_MAP[Object.hasOwn(STATUS_MAP,previewKey.value.replace(/AccountText$/,''))?previewKey.value.replace(/AccountText$/,''):toValue(status)]",
    ),
)
// Show the chosen option in a real chart selector. Keep all option labels live.
patch('src/components/StatsChart.vue', (s) =>
  s
    .replace('change: true', 'change: !!period.value.value.from')
    .replace(/label: t\('([^']+)'\)/g, "get label(){return t('$1')}")
    .replace(
      '</script>',
      `
import { previewKey } from '@/preview-key'
import { watch as watchPreview } from 'vue'
watchPreview(previewKey,key=>{
  const p=['24hours','7days','30days','thisQuarter','lastQuarter','12months','thisYear','lastYear','last5years','allTime'].indexOf(key)
  const i=['hour','day','week','month','year'].indexOf(key)
  if(p>=0)updatePeriod(periodOptions[p])
  if(i>=0)interval.value=intervalOptions.value[i]
},{immediate:true})
</script>`,
    ),
)
patch('src/components/SaveChanges.vue', (s) =>
  s
    .replace('{{ message }}', '<span>{{ previewMessage }}</span>')
    .replace(
      "{{ isError ? $t('retryIn', {seconds}) : '' }}",
      '<span v-if="isError"> {{ $t(\'retryIn\', {seconds:5}) }}</span>',
    )
    .replace('@click="retry"', '')
    .replace(
      '</script>',
      `
import { previewKey } from '@/preview-key'
const previewMessage=computed(()=>{
  const key=previewKey.value
  return t(['noChanges','savingChanges','changesSaved','errorSavingChanges'].includes(key)?key:isError.value?'errorSavingChanges':'noChanges')
})
import {watch as watchPreview} from 'vue'
watchPreview(previewKey,key=>{
  isError.value=['retryIn','retryNow','errorSavingChanges'].includes(key)
  isSaving.value=key==='savingChanges'
},{immediate:true})
</script>`,
    ),
)
interactive(
  'components/FloatingBtnMenu',
  "expanded.value = ['createOffer','createNeed','topup','send','receive','move'].includes(key)",
)
interactive(
  'pages/transactions/TransactionList',
  "filterDrawer.value = ['filters','dateRange','startDate','endDate','hideFilters'].includes(key)",
)
interactive(
  'features/topup/CreateTopup',
  `step.value = ['topupDisclaimerHeader','topupDisclaimerText','topupAcceptDisclaimer'].includes(key) ? 'disclaimer' : ['topupCheckoutHeader','topupCheckoutText','checkout'].includes(key) ? 'confirmation' : 'form'
if(step.value!=='form')amountToDepositInput.value='20'`,
  (s) =>
    s
      .replace('<q-card>', '<q-card v-if="settings">')
      .replace('const checkout = async () => {', 'const checkout = async () => { return;'),
)
interactive(
  'pages/admin/ManageAccounts',
  `visibleColumns.value = ['state','balance','creditLimit','maximumBalance',...(settingsKeys.includes(key)?[key]:[])]`,
  (s) =>
    s
      .replace('const columns = [', 'const columns = computed(()=>[')
      .replace(
        ']\n\nconst visibleColumnsOptions = columns.filter',
        '])\n\nconst visibleColumnsOptions = computed(()=>columns.value.filter',
      )
      .replace('|| !c.required)', '|| !c.required))'),
)
interactive(
  'pages/admin/CategoriesField',
  "showDialog.value=['editCategory','categoryName','categoryIcon','searchIcon'].includes(key);action.value=key==='editCategory'?'edit':'add'",
  (s) =>
    s
      .replace('const columns = [', 'const columns = computed(()=>[')
      .replace(']\n\nconst showDialog', '])\n\nconst showDialog'),
)
patch('src/components/NotificationsBanner.vue', (s) =>
  s
    .replace(
      'const permission = ref<NotificationPermission>(getNotificationPermission())',
      "import { previewKey } from '@/preview-key'; const permission = ref('default')",
    )
    .replace('() => isWebPushCompatible()', "() => previewKey.value!=='incompatibleNotificationsText'")
    .replace(
      "() => permission.value === 'denied'",
      "() => ['notificationsPermissionHelp','deniedNotificationsText'].includes(previewKey.value)",
    )
    .replace(
      'const enablePushNotifications = async () => {',
      'const enablePushNotifications = async () => {return;',
    ),
)
patch('src/components/ConfirmBtn.vue', (s) =>
  s.replace(
    'const hasButtonLabel',
    "import {previewKey} from '@/preview-key'; import {watch as watchPreview} from 'vue'; watchPreview(previewKey,key=>{if(['deleteAccountConfirmation','deleteAccountEmailText','moveBalanceTo','moveBalanceToHint'].includes(key))return;if(props.icon==='delete'&&['deleteNeed','deleteOffer','cantBeUndone'].includes(key)&&!document.querySelector('.q-dialog')) model.value=true;else model.value=false},{immediate:true}); const hasButtonLabel",
  ),
)
patch('src/pages/transactions/CreateTransactionSendQR.vue', (s) =>
  s.replace(
    /<qrcode-stream[^]*?\/>/,
    '<div class="qr-scanner flex flex-center"><q-icon name="qr_code_scanner" size="6rem" color="grey"/></div>',
  ),
)
patch('src/features/topup/useTopup.ts', (s) =>
  s.replace(
    'const account = toValue(options.account)',
    'if (!settings.value) return; const account = toValue(options.account)',
  ),
)
patch('src/pages/members/SignupMember.vue', (s) =>
  s
    .replace(
      'const minOffers = settings.value?.minOffers ?? 0',
      "const minOffers = previewKey.value==='signupOffer'?2:settings.value?.minOffers ?? 0",
    )
    .replace('signupMember.attributes.status !== "draft"', 'false')
    .replace(
      '</script>',
      `
import {previewKey,previewScreen} from '@/preview-key'
import {watch as watchPreview} from 'vue'
watchPreview([previewKey,initializing], ([key,loading])=>{
 if(!loading&&previewScreen.value==='SignupMember'){
   initializationFailed.value=key==='signupInitializationError'
   page.value=key.startsWith('signupComplete')||key==='goToMyAccount'?'complete':key==='signupOffer'?'offer':'profile'
 }
},{immediate:true})
</script>`,
    ),
)
patch('src/server/AccountingServer.ts', (s) =>
  s
    .replace('topups: ApiSerializer.extend', 'topup: ApiSerializer.extend')
    .replace(
      'enabled: false,\n      defaultAllowTopup: false',
      'enabled: true,\n      defaultAllowTopup: true',
    )
    .replace('allowTopup: false', 'allowTopup: true')
    .replace(
      '// Single currency',
      `server.get(urlAccounting + "/:code/topups/:id", (schema:any) => schema.topups.first())
    server.get(urlAccounting + "/currencies/stats/transfers", () => ({data:{attributes:{values:[300,320,350]}}}))
    // Single currency`,
    ),
)
patch('src/css/app.scss', (s) =>
  s.replace(
    /^@import url.*$/m,
    '@font-face { font-family: Inter; font-weight: 100 900; src: url(../assets/inter.woff2) } @font-face { font-family: Lora; font-weight: 400 700; src: url(../assets/lora.woff2) }',
  ),
)
cpSync(
  'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
  cwd + '/src/assets/inter.woff2',
)
cpSync(
  'node_modules/@fontsource-variable/lora/files/lora-latin-wght-normal.woff2',
  cwd + '/src/assets/lora.woff2',
)
for (const flavor of process.argv.length > 2 ? process.argv.slice(2) : ['komunitin', 'ces']) {
  if (!['komunitin', 'ces'].includes(flavor)) throw Error('Unsupported flavor')
  const target = 'public/' + flavor
  patch('index.html', (s) =>
    s
      .replace(/<script src="config.js.*<\/script>/, '')
      .replaceAll('href="icons/', 'href="/' + flavor + '/icons/')
      .replace('href="favicon.ico', 'href="/' + flavor + '/favicon.ico'),
  )
  patch('quasar.config.ts', (s) =>
    s
      .replace('{ path: "auth", server: false }', '"preview"')
      .replace('{ path: "push-notifications", server: false },', '')
      .replace('sourcemap: true', `publicPath: "/${flavor}/", sourcemap: false`)
      .replace(
        /ctx.prod \? \['rollup-plugin-visualizer'[^]*?\[vitePluginFlavorPublic/,
        '[vitePluginFlavorPublic',
      ),
  )
  run('node_modules/.bin/quasar', ['build', '-m', 'spa'], {
    cwd,
    env: { ...process.env, FLAVOR: flavor },
    stdio: 'inherit',
  })
  rmSync(target, { force: true, recursive: true })
  mkdirSync(target, { recursive: true })
  cpSync(cwd + '/dist/spa', target, { recursive: true })
}
