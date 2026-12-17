import { chromium } from '@playwright/test'
import catalog from '../src/catalog.json' with { type: 'json' }
import { writeFileSync } from 'node:fs'
const flavor = process.argv[2] || 'komunitin'
if (!['komunitin', 'ces'].includes(flavor)) throw Error('Unsupported preview')
let failures = 0
const b = await chromium.launch({ channel: 'chrome' })
const p = await b.newPage({ viewport: { width: 390, height: 705 } })
p.on('pageerror', (e) => {
  failures++
  console.log('Error', e.message.slice(0, 200))
})
p.on('console', (m) => {
  if (m.type() === 'error') {
    failures++
    console.log(m.text().slice(0, 120))
  }
})
await p.goto((process.env.TEST_PREVIEW || 'http://127.0.0.1:8787/') + flavor + '/index.html')
const messages = Object.fromEntries(
  Object.entries(catalog.languages['en-us'])
    .filter(([id]) => flavor === 'ces' || !id.startsWith('ces'))
    .map(([id, v]) => [id.split('.')[1], v]),
)
await p.evaluate(() => {
  window.addEventListener('message', (e) => {
    if (e.data?.from === 'komunitin') window.response = { ...window.response, ...e.data }
  })
})
await p.waitForFunction(() => document.querySelector('.q-toolbar__title'))
const seen = {}
// Revisit conditional states using the same key-driven controls as the editor.
const scenarios = [
  ...catalog.screens.map((s) => [s, 'home']),
  ...[
    'Member',
    'MemberOffers',
    'MemberNeeds',
    'MemberTransfers',
    'TransactionList',
    'AdminTransactionList',
    'Home',
  ].map((s) => [s, 'send']),
  ['Offer', 'deleteOffer'],
  ['Need', 'deleteNeed'],
  ['TransactionList', 'filters'],
  ['AdminTransactionList', 'filters'],
  ['CreateTopup', 'topupDisclaimerText'],
  ['CreateTopup', 'topupCheckoutText'],
  ...['new', 'accepted', 'submitted', 'committed', 'failed', 'deleted', 'rejected'].map((k) => [
    'Transaction',
    k,
  ]),
  ...[
    'pendingAccountText',
    'disabledAccountText',
    'suspendedAccountText',
    'moveBalanceTo',
    'deleteAccountEmailText',
  ].map((k) => ['Settings', k]),
  ...['signupOffer', 'signupComplete', 'signupInitializationError'].map((k) => ['SignupMember', k]),
  ...['retryNow', 'savingChanges', 'changesSaved'].map((k) => ['EditGroupSettings', k]),
  ...[
    '24hours',
    '7days',
    '30days',
    'thisQuarter',
    'lastQuarter',
    'thisYear',
    'lastYear',
    'last5years',
    'allTime',
    'hour',
    'day',
    'week',
    'year',
  ].map((k) => ['Stats', k]),
  ...[
    'topupPaymentId',
    'topupStatusPending',
    'topupStatusPaymentFailed',
    'topupStatusPaymentCompleted',
    'topupStatusTransferFailed',
    'topupStatusCanceled',
    'topupStatusCanceling',
  ].map((k) => ['TopupDetails', k]),
  ['EditGroupSettings', 'editCategory'],
  ['ForgotPassword', 'resetLinkSent'],
  ['CreateTransactionSendMultiple', 'selectFile'],
  ['Home', 'enableNotifications'],
  ['Home', 'deniedNotificationsText'],
  ['Home', 'incompatibleNotificationsText'],
]
for (const [screen, key] of scenarios) {
  if (['Pay', 'Nfc'].includes(screen) || (flavor === 'ces' && screen.includes('Topup'))) continue
  await p.evaluate(
    ({ screen, messages, key }) => {
      window.response = {}
      postMessage({ from: 'translate', screen, messages, key, force: true, lang: 'en-us' }, location.origin)
    },
    { screen, messages, key },
  )
  await p.waitForTimeout(520)
  const { keys = [], screen: to } = await p.evaluate(() => window.response || {})
  console.log(
    screen,
    to ?? '-',
    keys.length,
    (await p.locator('body').innerText()).slice(0, 80).replaceAll('\n', ' '),
  )
  if (screen === to || !to)
    for (const key of keys) if (!(seen[key] ??= []).includes(screen)) seen[key].push(screen)
}
if (failures || !seen.offers?.includes('OfferList') || Object.keys(seen).length < 280)
  throw Error('Incomplete screen scan for ' + flavor + ' with ' + failures + ' errors')
writeFileSync(
  flavor === 'ces' ? 'src/visible-ces.json' : 'src/visible.json',
  JSON.stringify(seen, null, 2) + '\n',
)
await b.close()
