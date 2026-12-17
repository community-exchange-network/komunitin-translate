import { computed, ref, shallowRef, watch } from 'vue'
import catalog from './catalog.json'
import scanned from './visible.json'
import cesScanned from './visible-ces.json'
import {
  source,
  ids,
  invalid,
  baseline,
  bare,
  isCes,
  fileName,
  warnings,
  supported,
  type Messages,
  type Patch,
  type Snapshot,
} from './shared'
import { strToU8, zipSync } from 'fflate'
export const version = catalog.version
export const uses: Record<
  string,
  { screens: string[]; refs: { file: string; line: number; text: string }[] }
> = catalog.uses
export function seenFor(id: string) {
  const seen: Record<string, string[]> = isCes(id) ? cesScanned : scanned
  return seen[bare(id)] ?? []
}
export const screens = catalog.screens.filter((s) => !['Nfc', 'Pay'].includes(s))
const order =
  'home transactions offers needs members group balance send receive createOffer createNeed post notifications search editProfile settings logIn'
    .split(' ')
    .map((k) => 'index.' + k)
    .filter((k) => source[k])
export const sorted = [...new Set([...order, ...ids])]
export const native: Messages = {
  ca: 'Català',
  es: 'Español',
  it: 'Italiano',
  fr: 'Français',
  'en-gb': 'English (UK)',
  de: 'Deutsch',
  nl: 'Nederlands',
  pt: 'Português',
  'pt-br': 'Português (Brasil)',
  eu: 'Euskara',
  gl: 'Galego',
  eo: 'Esperanto',
  sv: 'Svenska',
  fi: 'Suomi',
  da: 'Dansk',
  el: 'Ελληνικά',
  pl: 'Polski',
  ro: 'Română',
  ar: 'العربية',
  tr: 'Türkçe',
  uk: 'Українська',
  ja: '日本語',
  zh: '中文',
  hi: 'हिन्दी',
  ru: 'Русский',
  he: 'עברית',
  hu: 'Magyar',
  ko: '한국어',
  cs: 'Čeština',
}
type Draft = {
  patch: Patch
  reviewed: Messages
  flagged: string[]
  ai: string[]
  last: string
  cache?: Snapshot
}
type Result = { state: Snapshot; conflicts?: string[] }
function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem('kt:' + key) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}
export const storageError = ref(false)
export function save(key: string, value: unknown) {
  try {
    localStorage.setItem('kt:' + key, JSON.stringify(value))
  } catch {
    storageError.value = true
  }
}
export const user = ref<{ login: string; id: number } | null>(null)
export const lang = ref(read('language', 'es'))
export const extra = ref<string[]>(read('extra', []))
const defaultKey = 'index.offers'
function restore(l: string): Draft {
  const d = read<Draft>(l, { patch: {}, flagged: [], reviewed: {}, ai: [], last: defaultKey })
  if (!Object.hasOwn(source, d.last)) d.last = defaultKey
  return d
}
const draft = ref<Draft>(restore(lang.value))
const fixture = (l: string): Messages => (catalog.languages as Record<string, Messages>)[l] ?? {}
export const remote = computed(() => draft.value.cache)
export const base = computed<Messages>(() => remote.value?.values ?? fixture(lang.value))
export const current = ref(draft.value.last)
export const file = ref('all')
export const filter = ref('all')
export const query = ref('')
export const modal = ref('')
export const menu = ref('')
export const syncing = ref(false)
export const publishing = ref(false)
export const syncError = ref('')
export const notice = ref('')
let timer: ReturnType<typeof setTimeout>
export function toast(text: string) {
  notice.value = text
  clearTimeout(timer)
  timer = setTimeout(() => (notice.value = ''), 4200)
}
const history = shallowRef<Draft[]>([])
export const edited = computed(() => Object.keys(draft.value.patch))
export const reviewed = computed(() => draft.value.reviewed)
export const flagged = computed(() => draft.value.flagged)
export const ai = computed(() => draft.value.ai)
export const values = computed<Messages>(() => {
  const vals = { ...base.value }
  for (const [id, p] of Object.entries(draft.value.patch)) vals[id] = p.value
  return vals
})
export const conflicts = computed(() =>
  edited.value.filter((id) => {
    const p = draft.value.patch[id],
      v = base.value[id] ?? ''
    return p.value !== v && p.base !== v
  }),
)
export const unsafe = computed(() => edited.value.filter((id) => invalid(id, values.value[id])))
export const scope = computed(() =>
  file.value === 'all' ? sorted : sorted.filter((id) => id.startsWith(file.value + '.')),
)
export const total = computed(() => scope.value.filter((id) => values.value[id]?.trim()).length)
export function persist() {
  draft.value.last = current.value
  save(lang.value, draft.value)
}
// Keep the cursor local to this tab, but use the newest saved work before the next edit.
export function receiveDraft() {
  const incoming = restore(lang.value)
  const before = values.value[current.value]
  const changed =
    incoming.cache?.head !== remote.value?.head ||
    JSON.stringify(incoming.patch) !== JSON.stringify(draft.value.patch) ||
    JSON.stringify(incoming.reviewed) !== JSON.stringify(reviewed.value) ||
    JSON.stringify(incoming.flagged) !== JSON.stringify(flagged.value) ||
    JSON.stringify(incoming.ai) !== JSON.stringify(ai.value)
  if (!changed) return
  draft.value = { ...incoming, last: current.value }
  history.value = []
  lastId = ''
  if (values.value[current.value] !== before) toast('Translation updated in another tab')
}
watch(current, persist)
export const issues = shallowRef<Messages>({})
let checkTimer: ReturnType<typeof setTimeout>
watch(
  [values, lang],
  () => {
    clearTimeout(checkTimer)
    checkTimer = setTimeout(() => {
      issues.value = warnings(lang.value, values.value)
    }, 160)
  },
  { immediate: true },
)
const sticky = ref('')
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
export const matched = computed(() => {
  const q = fold(query.value.trim())
  return scope.value.filter(
    (id) => !q || sticky.value === id || fold([id, source[id], values.value[id]].join(' ')).includes(q),
  )
})
export const filters: Messages = {
  all: 'All strings',
  empty: 'Untranslated',
  translated: 'Translated',
  unreviewed: 'Needs review',
  reviewed: 'Reviewed',
  ai: 'AI drafts',
  flagged: 'Flagged',
  issues: 'With issues',
  edited: 'Local changes',
  conflict: 'Conflicts',
}
export function includes(id: string, f: string) {
  const v = values.value[id]
  switch (f) {
    case 'empty':
      return !v?.trim()
    case 'translated':
      return !!v?.trim()
    case 'unreviewed':
      return !v || reviewed.value[id] !== v
    case 'reviewed':
      return !!v && reviewed.value[id] === v
    case 'ai':
      return ai.value.includes(id)
    case 'flagged':
      return flagged.value.includes(id)
    case 'issues':
      return !!issues.value[id]
    case 'edited':
      return edited.value.includes(id)
    case 'conflict':
      return conflicts.value.includes(id)
    default:
      return true
  }
}
export const list = computed(() =>
  matched.value.filter((id) => sticky.value === id || includes(id, filter.value)),
)
export function choose(id: string) {
  sticky.value = ''
  current.value = id
  menu.value = ''
}
export function reveal(id: string) {
  if (!id) return
  if (!list.value.includes(id)) {
    query.value = ''
    filter.value = 'all'
    file.value = 'all'
  }
  choose(id)
  modal.value = ''
}
watch(list, (rows) => {
  if (rows.length && !rows.includes(current.value)) choose(rows[0])
})
watch([query, file, filter], () => {
  sticky.value = ''
  if (!list.value.includes(current.value)) choose(list.value[0] ?? current.value)
})
let generation = 0
export function changeLanguage(l: string) {
  if (!supported(l) || publishing.value || batch.value) return
  persist()
  generation++
  lang.value = l
  if (!native[l] && !extra.value.includes(l)) {
    extra.value.push(l)
    save('extra', extra.value)
  }
  save('language', l)
  draft.value = restore(l)
  history.value = []
  choose(draft.value.last)
  query.value = ''
  file.value = 'all'
  filter.value = 'all'
  menu.value = modal.value = ''
  syncError.value = ''
  syncing.value = false
  if (user.value) sync()
}
export function step(n: number) {
  const idx = sorted.indexOf(current.value)
  const ranked = n > 0 ? list.value : [...list.value].reverse()
  const next =
    ranked.find((id) => (sorted.indexOf(id) - idx) * n > 0) ?? ranked.find((id) => id !== current.value)
  if (next) choose(next)
  else {
    sticky.value = ''
    toast('End of this selection')
  }
}
let lastEdit = 0
let lastId = ''
function remember(id = '') {
  if (!id || lastId !== id || Date.now() - lastEdit > 1300) {
    const row = { ...draft.value, cache: undefined }
    history.value = [...history.value.slice(-19), JSON.parse(JSON.stringify(row))]
  }
  lastId = id
  lastEdit = Date.now()
}
export const canUndo = computed(() => history.value.length > 0)
export function undo() {
  if (!history.value.length) return
  draft.value = { ...history.value.at(-1)!, cache: draft.value.cache }
  history.value = history.value.slice(0, -1)
  lastId = ''
  reveal(draft.value.last)
  persist()
}
function write(id: string, value: string, machine = false) {
  const before = base.value[id] ?? ''
  const doc = draft.value
  if (value === before) delete doc.patch[id]
  else doc.patch[id] = { base: doc.patch[id]?.base ?? before, value }
  delete doc.reviewed[id]
  doc.ai = doc.ai.filter((k) => k !== id)
  if (machine) doc.ai.push(id)
}
export function edit(value: string, machine = false) {
  const id = current.value
  sticky.value = id
  remember(machine ? '' : id)
  write(id, value, machine)
  persist()
}
export function flag(id: string) {
  remember()
  if (id === current.value) sticky.value = id
  draft.value.flagged = flagged.value.includes(id)
    ? flagged.value.filter((k) => k !== id)
    : [...flagged.value, id]
  persist()
}
export function review() {
  const id = current.value,
    v = values.value[id]
  if (!v || invalid(id, v)) return toast(invalid(id, v) || 'Add a translation first.')
  remember()
  draft.value.reviewed[id] = v
  draft.value.ai = ai.value.filter((k) => k !== id)
  draft.value.flagged = flagged.value.filter((k) => k !== id)
  persist()
  step(1)
}
export function resolve(id: string, mine: boolean) {
  if (mine) draft.value.patch[id].base = base.value[id] ?? ''
  else write(id, base.value[id] ?? '')
  persist()
}
async function api<T>(path: string, body?: object, signal?: AbortSignal): Promise<T> {
  const r = await fetch(
    '/api/' + path,
    body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal,
        }
      : {},
  )
  const result: any = await r.json().catch(() => ({ error: 'Service unavailable. Try again.' }))
  if (r.status === 401) {
    user.value = null
    modal.value = 'login'
  }
  if (!r.ok || result.error) throw Error(result.error || 'Service unavailable')
  return result
}
export function requireLogin(action: string) {
  if (user.value) return true
  pending.value = action
  modal.value = 'login'
  return false
}
export const pending = ref('')
export async function connect() {
  if (location.search.includes('auth=')) {
    toast('GitHub sign-in did not finish. You can try again.')
    window.history.replaceState({}, '', '/')
  }
  try {
    user.value = (await api<{ user: typeof user.value }>('session')).user
    if (user.value) await sync()
  } catch {
    syncError.value = 'Offline · using saved strings'
  }
}
export async function logout() {
  try {
    await api('logout', {})
  } catch {
    toast('Could not sign out. Check your connection and try again.')
    return
  }
  user.value = null
  menu.value = ''
  toast('Signed out. Drafts are still saved in this browser.')
}
export async function sync(force = false, publish = false) {
  if (!user.value || syncing.value || publishing.value) return
  const language = lang.value
  const target = generation
  syncing.value = true
  publishing.value = publish
  syncError.value = ''
  try {
    const patch = publish ? JSON.parse(JSON.stringify(draft.value.patch)) : undefined
    const { state } = await api<Result>(publish ? 'publish' : 'catalog', { lang: language, force, patch })
    if (lang.value !== language || generation !== target) return
    for (const [id, p] of Object.entries(draft.value.patch)) {
      const theirs = state.values[id] ?? ''
      if (theirs === p.value) delete draft.value.patch[id]
      else if (patch?.[id]?.value === theirs) p.base = theirs
    }
    draft.value.cache = state
    persist()
    if (conflicts.value.length) modal.value = 'conflicts'
    else if (publish) {
      history.value = []
      modal.value = 'success'
    } else if (force) toast('Up to date with ' + (state.pr ? 'PR #' + state.pr.number : state.branch))
  } catch (e) {
    if (lang.value === language && generation === target) {
      syncError.value = (e as Error).message
      if (force || publish) toast(syncError.value)
    }
  } finally {
    if (lang.value === language && generation === target) syncing.value = publishing.value = false
  }
}
export const suggestions = ref<string[]>([])
export const thinking = ref(false)
export const aiError = ref('')
let suggestionToken = 0
watch([current, lang], () => {
  suggestionToken++
  suggestions.value = []
  aiError.value = ''
  thinking.value = false
})
function context(keys: string[]) {
  const terms = [
    'group',
    'transaction',
    'price',
    'offer',
    'need',
    'member',
    'send',
    'receive',
    'balance',
    'currency',
    'account',
    'amount',
    'creditLimit',
    'maximumBalance',
    'committed',
    'contribute',
  ]
  const all = [
    ...new Set([
      ...terms.map((k) => 'index.' + k),
      ...terms.map((k) => 'ces.' + k),
      'admin.move',
      'cesAdmin.move',
      ...keys,
      ...keys.map(baseline),
    ]),
  ]
  const examples: Messages = {}
  for (const k of all)
    if (
      values.value[k] &&
      values.value[k].length < 500 &&
      Object.keys(examples).length < 44 &&
      JSON.stringify(examples).length < 7400
    )
      examples[k] = values.value[k]
  return examples
}
export async function suggest() {
  if (!requireLogin('AI suggestions') || thinking.value) return
  const token = ++suggestionToken
  thinking.value = true
  aiError.value = ''
  const keys = [current.value]
  try {
    const result = await api<{ translations: string[] }>('ai', {
      lang: lang.value,
      keys,
      options: true,
      context: context(keys),
    })
    if (token === suggestionToken) suggestions.value = result.translations
  } catch (e) {
    if (token === suggestionToken) aiError.value = (e as Error).message
  } finally {
    if (token === suggestionToken) thinking.value = false
  }
}
export const batch = ref<{ done: number; total: number } | null>(null)
export const blanks = computed(() => scope.value.filter((id) => !values.value[id]?.trim()))
let controller: AbortController
export function stop() {
  controller?.abort()
}
export async function fill() {
  if (!requireLogin('AI translation') || batch.value) return
  modal.value = ''
  const todo = [...blanks.value]
  controller = new AbortController()
  batch.value = { done: 0, total: todo.length }
  remember()
  let filled = 0
  try {
    while (todo.length) {
      const keys = todo.splice(0, 20)
      const result = await api<{ translations: string[] }>(
        'ai',
        { lang: lang.value, keys, options: false, context: context(keys) },
        controller.signal,
      )
      keys.forEach((id, i) => {
        const value = result.translations[i]
        if (!values.value[id]?.trim() && value && !invalid(id, value)) {
          write(id, value, true)
          filled++
        }
      })
      persist()
      batch.value.done += keys.length
    }
    toast(
      filled +
        (filled === 1 ? ' draft added.' : ' drafts added.') +
        ' Use the AI drafts filter to review them.',
    )
  } catch (e) {
    toast(controller.signal.aborted ? 'Stopped. ' + filled + ' drafts saved.' : (e as Error).message)
  } finally {
    batch.value = null
  }
}
export function download() {
  const json: Record<string, Messages> = {}
  for (const [id, value] of Object.entries(values.value)) {
    if (!value || !Object.hasOwn(source, id)) continue
    const path = fileName(id, lang.value)
    ;(json[path] ??= {})[bare(id)] = value
  }
  const bytes = zipSync(
    Object.fromEntries(
      Object.entries(json).map(([k, v]) => [k, strToU8(JSON.stringify(v, null, 2) + '\n')]),
    ),
  )
  const link = document.createElement('a')
  link.download = 'komunitin-' + lang.value + '.zip'
  link.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/zip' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  menu.value = ''
}
