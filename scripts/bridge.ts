// Compiled into a separate copy of the upstream app with its own in-memory router.
import { defineBoot } from '#q-app'
import { auth } from '@/store/me'
import store from '@/store'
import server from '@/server'
import { mockToken } from '@/server/AuthServer'
import { Auth } from '@/plugins/Auth'
import { i18n, setLocale } from './i18n'
import { previewKey, previewScreen } from '@/preview-key'
import { Notify } from 'quasar'
import { nextTick } from 'vue'

const send = (payload: object) => parent.postMessage({ from: 'komunitin', ...payload }, location.origin)
const schema: any = server.schema
const first = schema.members.first()
const photos = ['1509440159596-0249088772ff', '1542838132-92c53300491e']
const portraits = ['1494790108377-be9c29b29330', '1500648767791-00dcc994a43e']
const img = (id: string) => ({ url: location.origin + '/sample/' + id + '.jpg', alt: '' })
schema.groups.all().models.forEach((g: any, i: number) => {
  if (i > 0) g.update({ image: null })
})
schema.groups.first().update({ name: 'Ecoxarxa del Bages', image: img(photos[1]) })
schema.members
  .all()
  .models.forEach((m: any, i: number) =>
    m.update({
      image: i < 4 ? img(portraits[i === 0 ? 1 : i % 2]) : null,
      ...(i < 4 ? { name: ['Jordi Serra', 'Marc Riera', 'Laia Martí', 'Pau Soler'][i] } : {}),
    }),
  )
const posts = schema.posts.all().models
posts.forEach((p: any, i: number) => {
  const bread = i % 2 === 0
  p.update({
    images: [img(photos[+!bread])],
    updated: new Date(Date.now() - (i + 1) * 3600000).toISOString(),
    title: p.type === 'needs' ? 'Classes de guitarra' : bread ? 'Pa de pagès' : 'Verdures de l’hort',
    description:
      p.type === 'needs'
        ? 'Busco algú per aprendre a tocar la guitarra.'
        : bread
          ? 'Pa artesà de farina ecològica, fet al forn de llenya. Enfornem cada dissabte al matí.'
          : 'Cistella de verdures fresques de temporada. Recollida a la plaça del mercat.',
    value: bread ? '4' : '8',
    ...(i === 0 ? { member: schema.members.all().models[2] } : {}),
  })
})
const topup = server.create('topup', {
  account: schema.accounts.first(),
  transfer: schema.transfers.first(),
})
const params: any = {
  code: 'GRP0',
  memberCode: first.code,
  memberId: first.id,
  offerCode: posts[0].code,
  needCode: posts.find((p: any) => p.type === 'needs').code,
  transferCode: schema.transfers.first().id,
  id: topup.id,
}
const translated = new Map<string, string>()
const norm = (s: string) => s?.replace(/\s+/g, ' ').trim()
i18n.global.setPostTranslationHandler((message, key) => {
  if (typeof message === 'string' && key && (translated.get(norm(message)) !== active || key === active))
    translated.set(norm(message), String(key))
  return message
})
let active = '',
  inspect = false,
  sequence = 0,
  frame = 0,
  last = '',
  scrollToMatch = false
const find = () => {
  frame = 0
  const hits: HTMLElement[] = []
  const nodes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  const matches = new Map<HTMLElement, string>()
  function add(element: HTMLElement, value: string) {
    const key = translated.get(norm(value))
    if (
      key &&
      !element?.closest('.q-fab__actions--closed,.q-fab__label--internal-hidden') &&
      element?.offsetWidth &&
      element.offsetHeight &&
      element.getBoundingClientRect().right > 0 &&
      element.getBoundingClientRect().left < innerWidth &&
      !element.closest('.q-drawer--on-top.q-drawer--left[aria-hidden=true]')
    ) {
      matches.set(element, key)
      if (key === active) hits.push(element)
    }
  }
  while (nodes.nextNode()) add(nodes.currentNode.parentElement!, nodes.currentNode.textContent!)
  document.querySelectorAll<HTMLElement>('[placeholder],[aria-label],[title]').forEach((el) => {
    for (const attr of ['placeholder', 'aria-label', 'title'])
      if (el.hasAttribute(attr)) add(el, el.getAttribute(attr)!)
  })
  if (['deleteOffer', 'deleteNeed', 'topupDisclaimerText'].includes(active)) {
    const el = document.querySelector<HTMLElement>(
      active === 'topupDisclaimerText'
        ? '.q-card-section .q-markdown,.q-card__section .text-on-surface-medium'
        : '.q-dialog .column.q-gutter-md > div:first-child',
    )
    if (el) {
      matches.set(el, active)
      hits.push(el)
    }
  }
  document.querySelectorAll<HTMLElement>('[data-key]').forEach((el) => {
    if (!matches.has(el)) delete el.dataset.key
  })
  for (const [el, key] of matches) el.dataset.key = key
  document.querySelectorAll('.kt-mark').forEach((el) => {
    if (!hits.includes(el as HTMLElement)) el.classList.remove('kt-mark')
  })
  hits.forEach((el) => el.classList.add('kt-mark'))
  if (hits.length && scrollToMatch) {
    hits[0].scrollIntoView({ block: 'nearest', inline: 'nearest' })
    scrollToMatch = false
  }
  const msg = { key: active, found: hits.length, keys: [...new Set(matches.values())] }
  if (last !== JSON.stringify(msg)) {
    last = JSON.stringify(msg)
    send(msg)
  }
}
const queue = () => {
  if (!frame) frame = requestAnimationFrame(find)
}
const css = document.createElement('style')
css.textContent =
  '.kt-mark,body.inspect [data-key]:hover{outline:2px solid #7352e8!important;outline-offset:3px;border-radius:4px;background:#a98bff38!important;box-shadow:0 0 0 5px #ac92ff24} body.inspect [data-key]{cursor:crosshair!important}'
document.head.append(css)
new MutationObserver(queue).observe(document.body, {
  subtree: true,
  childList: true,
  characterData: true,
  attributes: true,
  attributeFilter: ['placeholder', 'title', 'aria-label', 'hidden'],
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') send({ escape: true })
})
document.addEventListener(
  'click',
  (e) => {
    const el = e.target as HTMLElement
    if (inspect || e.altKey) {
      const tag =
        el.closest<HTMLElement>('[data-key]') ||
        el.closest('a,button')?.querySelector<HTMLElement>('[data-key]')
      e.preventDefault()
      e.stopImmediatePropagation()
      if (tag) send({ pick: tag.dataset.key })
    } else if (el.closest('a[target],a[href^="http"]')) e.preventDefault()
  },
  true,
)
export default defineBoot(async ({ router }) => {
  await auth.processTokenResponse(mockToken(Auth.SCOPES, { userId: schema.users.first().id }))
  await store.dispatch('authorize')
  store.commit('notificationsBannerDismissed', true)
  let dismiss: (() => void) | undefined
  let overlay = ''
  router.beforeEach((to) => (to.name === 'Logout' ? { name: 'Login' } : true))
  router.afterEach((to) => {
    if (!overlay || to.name !== 'Home') send({ screen: to.name })
    queue()
  })
  let currentLocale = ''
  let route = ''
  window.addEventListener('message', async (event) => {
    if (event.source !== parent || event.origin !== location.origin || event.data?.from !== 'translate')
      return
    const { screen, key, messages, lang, picking, force } = event.data
    const seq = ++sequence
    inspect = picking
    document.body.classList.toggle('inspect', inspect)
    if (currentLocale !== lang) {
      await setLocale(lang, true)
      if (seq !== sequence) return
      currentLocale = lang
      document.documentElement.lang = lang
      document.documentElement.dir = /^(ar|he|fa|ur)\b/.test(lang) ? 'rtl' : 'ltr'
    }
    scrollToMatch ||= key !== active || force
    active = key
    previewScreen.value = screen
    previewKey.value = key
    store.commit(
      'notificationsBannerDismissed',
      ![
        'dismiss',
        'enableNotifications',
        'enableNotificationsText',
        'notificationsPermissionHelp',
        'deniedNotificationsText',
        'incompatibleNotificationsText',
      ].includes(key),
    )
    i18n.global.setLocaleMessage(i18n.global.locale.value, messages)
    const special = ['ProfileMenu', 'CommunityMenu', 'Message'].includes(screen)
    const target = special ? 'Home' : screen
    const moving = force || screen !== route
    if (moving) {
      overlay = special ? screen : ''
      if (document.querySelector('.q-menu'))
        document.body.dispatchEvent(
          new KeyboardEvent('keyup', { key: 'Escape', keyCode: 27, bubbles: true }),
        )
      if (screen !== 'Message') {
        dismiss?.()
        dismiss = undefined
      }
    }
    if (active !== 'menu' && store.state.ui.drawerState && innerWidth < 1000 && moving)
      store.commit('drawerState', false)
    if (target && moving && router.hasRoute(target)) {
      last = ''
      route = screen
      const path = router.getRoutes().find((r) => r.name === target)!.path
      const selected = Object.fromEntries(Object.entries(params).filter(([k]) => path.includes(':' + k)))
      await router.replace({ name: target, params: selected as any }).catch(() => send({ failed: screen }))
    }
    await nextTick()
    if (seq !== sequence) return
    if (moving && screen === 'ProfileMenu')
      requestAnimationFrame(() => document.getElementById('profile')?.click())
    if (moving && screen === 'CommunityMenu') store.commit('drawerState', true)
    if (screen === 'Message') {
      dismiss?.()
      dismiss = Notify.create({
        group: false,
        position: 'top',
        color: active.startsWith('Error') ? 'negative' : 'info',
        timeout: 0,
        message: ['open', 'dismiss'].includes(active)
          ? i18n.global.t('notifications')
          : i18n.global.t(active, { line: 2, column: 3, rows: 100, num: 3, amount: '10 €' }),
        actions: ['open', 'dismiss'].includes(active)
          ? ['open', 'dismiss'].map((k) => ({ label: i18n.global.t(k), color: 'white' }))
          : undefined,
      })
    }
    if (special) setTimeout(queue, 400)
    queue()
  })
  await router.replace({ name: 'Home' })
  send({ ready: true })
})
