import { baseCompile } from '@intlify/message-compiler'
import original from './source.json' with { type: 'json' }
import guides from './guides.json' with { type: 'json' }

export type Messages = Record<string, string>
export type Patch = Record<string, { base: string; value: string }>
export type Snapshot = {
  head: string
  branch: string
  values: Messages
  pr?: { url: string; number: number }
}
export const source: Messages = original
export const sections: Messages = {
  index: 'Index',
  admin: 'Admin',
  topup: 'Contributions',
  ces: 'CES · Index',
  cesAdmin: 'CES · Admin',
}
export const ids = Object.keys(source)
export const isCes = (id: string) => id.startsWith('ces')
export const bare = (id: string) => id.split('.')[1]
export const baseline = (id: string) => id.replace(/^cesAdmin\./, 'admin.').replace(/^ces\./, 'index.')
export const fileName = (id: string, lang: string) => {
  const part = id.split('.')[0]
  return (
    (isCes(id) ? 'flavors/ces/' : '') +
    lang +
    '/' +
    (part === 'ces' ? 'index' : part === 'cesAdmin' ? 'admin' : part) +
    '.json'
  )
}
export function supported(lang: string) {
  if (
    typeof lang !== 'string' ||
    !/^([a-z]{2,3})(-[a-z]{2}|-\d{3}|-[a-z]{4})?$/.test(lang) ||
    lang === 'en-us'
  )
    return false
  try {
    return !!new Intl.DisplayNames('en', { type: 'language', fallback: 'none' }).of(lang)
  } catch {
    return false
  }
}
export const languageName = (lang: string, locale = 'en') =>
  new Intl.DisplayNames(locale, { type: 'language' }).of(lang) ?? lang
export const placeholders = (value: string) =>
  [...value.matchAll(/\{\s*([\w-]+)\s*\}/g)].map((m) => m[1]).sort()
export function invalid(id: string, value: string) {
  if (!value) return ''
  if (!value.trim()) return 'Enter a translation or clear the field.'
  if (value.length > Math.max(800, source[id].length * 4)) return 'This translation is too long.'
  if (/<\/?[a-z!][^>]*>/i.test(value)) return 'HTML tags are not supported.'
  if (value.split('|').length !== source[id].split('|').length)
    return 'Keep the same number of plural forms separated by |.'
  if (placeholders(source[id]).join('|') !== placeholders(value).join('|'))
    return 'Keep all original placeholders, including repeated ones.'
  if (/[{}@|]/.test(value)) {
    try {
      baseCompile(value, { jit: true })
    } catch {
      return 'Invalid Vue message syntax. Check braces, @ and plural forms.'
    }
  }
  return ''
}

const rows = (s: string) =>
  s
    .split('\n')
    .filter((l) => l.startsWith('|'))
    .map((l) =>
      l
        .split('|')
        .slice(1, -1)
        .map((c) => c.replaceAll('**', '').trim()),
    )
const [intro, terms] = guides.base.split('## Translations')
const definitions = rows(intro).slice(2)
export const glossary = rows(terms)
  .slice(2)
  .map(([term, ...values]) => ({
    term,
    definition:
      definitions
        .find((r) => r[0].split(' / ')[0] === term.split(' / ')[0])
        ?.slice(1)
        .join('. ') || '',
    values: Object.fromEntries(['ca', 'es', 'it', 'fr'].map((l, i) => [l, values[i]])) as Messages,
  }))
export const cesTerms = rows(guides.ces).slice(2)
const clean = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
const stems = (s: string) =>
  clean(s)
    .split(/[^\p{L}]+/u)
    .filter(Boolean)
    .map((w) => (w.length > 4 ? w.slice(0, Math.max(4, w.length - 2)) : w))
const has = (text: string, word: string) =>
  stems(word).every((stem) =>
    clean(text)
      .split(/[^\p{L}]+/u)
      .some((w) => w.startsWith(stem)),
  )
const concepts: Messages = {
  community: 'group',
  want: 'need',
  transfer: 'transaction',
  value: 'price',
  move: 'move',
  member: 'member',
  currency: 'currency',
  balance: 'balance',
  send: 'send',
  receive: 'receive',
  account: 'account',
  amount: 'amount',
  offer: 'offer',
  contribute: 'contribute',
}
export function guidelines(lang: string, values: Messages, ces = false) {
  const list = ces
    ? cesTerms.map(([base, term]) => ({ term, base: base.split(' (')[0], preferred: '' }))
    : glossary.map((g) => ({ term: g.term, base: g.term, preferred: g.values[lang.split('-')[0]] || '' }))
  return list.flatMap(({ term, base, preferred }) => {
    const key =
      concepts[base.toLowerCase()] ??
      base.replace(/ (.)/g, (_, s) => s.toUpperCase()).replace(/^./, (s) => s.toLowerCase())
    const prefix = key === 'move' ? ['admin.', 'cesAdmin.'] : ['index.', 'ces.']
    const use = preferred || values[prefix[+ces] + key] || ''
    return term
      .split(' / ')
      .map((word, i) => ({
        word,
        use: use.split(' / ')[i] || '',
        avoid: ces ? values[prefix[0] + key] || '' : '',
      }))
  })
}
export function warnings(lang: string, values: Messages) {
  const problems: Messages = {}
  const groups = new Map<string, Set<string>>()
  const guide = [false, true].map((c) =>
    guidelines(lang, values, c)
      .filter((g) => g.word.length > 3)
      .map((g) => ({ ...g, match: new RegExp('\\b' + g.word.replace(/y$/, '(?:y|ie)') + 's?\\b', 'i') })),
  )
  const signature = (id: string) => String(isCes(id)) + source[id].toLowerCase().trim()
  for (const id of ids) {
    if (!values[id]) continue
    const sig = signature(id)
    if (!groups.has(sig)) groups.set(sig, new Set())
    groups.get(sig)!.add(clean(values[id].trim()))
  }
  for (const id of ids) {
    const value = values[id]
    if (!value) continue
    const error = invalid(id, value)
    if (error) {
      problems[id] = error
      continue
    }
    const ces = isCes(id)
    if (ces && source[id] !== source[baseline(id)] && value === values[baseline(id)])
      problems[id] = 'Identical to the default translation. Check the CES meaning.'
    else if (groups.get(signature(id))!.size > 1)
      problems[id] = 'Other strings with the same English text use a different translation.'
    else
      for (const { word, match, use, avoid } of guide[+ces]) {
        const phrase = source[id]
          .replace(/\{[^}]*\}/g, '')
          .replace(/open source|want to|you offer|to transfer|move on/gi, '')
        if (!match.test(phrase)) continue
        if (avoid && has(value, avoid)) {
          problems[id] = 'CES uses “' + word + '”. Check the default term “' + avoid + '”.'
          break
        }
        if (use && !has(value, use)) {
          problems[id] = 'Check “' + word + '” against “' + use + '”.'
          break
        }
      }
  }
  return problems
}
