<script setup lang="ts">
import { computed, ref, watch, nextTick, onMounted, onUnmounted } from 'vue'
import {
  ArrowRight,
  ChevronDown,
  CheckCheck,
  Flag as Bookmark,
  Search,
  ListFilter,
  Sparkles,
  Keyboard,
  BookOpen,
  CloudCheck,
  GitPullRequest,
  Copy,
  Undo2,
  ArrowDownToLine,
  FolderOpen,
  ArrowDown,
  ArrowUp,
  CornerDownLeft,
  TriangleAlert,
  LoaderCircle,
  X,
  CircleDashed,
  RefreshCw,
  Download,
  LogOut,
  Ellipsis,
  CheckCircle2,
  PanelRight,
  Languages,
  Check,
  FileJson,
  CodeXml,
  Plus,
  RotateCcw,
} from 'lucide-vue-next'
import Flag from './Flag.vue'
import Preview from './Preview.vue'
import Git from './Git.vue'
import Dialogs from './Dialogs.vue'
import {
  source,
  languageName,
  sections,
  invalid,
  isCes,
  baseline,
  bare,
  placeholders,
  supported,
} from './shared'
import {
  modal,
  menu,
  toast,
  notice,
  storageError,
  user,
  connect,
  logout,
  query,
  file,
  filter,
  filters,
  scope,
  total,
  current,
  choose,
  step,
  review,
  values,
  list,
  matched,
  edited,
  issues,
  ai,
  flagged,
  flag,
  edit,
  canUndo,
  undo,
  suggestions,
  thinking,
  suggest,
  aiError,
  batch,
  stop,
  conflicts,
  includes,
  lang,
  native,
  extra,
  changeLanguage,
  download,
  sync,
  syncing,
  syncError,
  remote,
  publishing,
  base,
  requireLogin,
  receiveDraft,
  persist,
} from './desk'

const search = ref<HTMLInputElement>()
const input = ref<HTMLTextAreaElement>()
const scroll = ref<HTMLElement>()
const langQuery = ref('')
const mobile = ref(false)
const langs = computed(() =>
  [...new Set(['es', 'ca', 'fr', 'it', ...extra.value, ...Object.keys(native)])].filter((l) =>
    [l, languageName(l), native[l]].join(' ').toLowerCase().includes(langQuery.value.toLowerCase()),
  ),
)
const progress = computed(() => Math.round((total.value / scope.value.length) * 100))
const key = computed(() => bare(current.value))
const idx = computed(() => list.value.indexOf(current.value))
const invalidMsg = computed(() => invalid(current.value, values.value[current.value] ?? ''))
function toggle(id: string) {
  menu.value = menu.value === id ? '' : id
  langQuery.value = ''
  if (menu.value === 'language')
    nextTick(() => document.querySelector<HTMLInputElement>('.language input')?.focus())
}
function open(id: string) {
  menu.value = ''
  modal.value = id
}
function focus() {
  nextTick(() => {
    input.value?.focus({ preventScroll: true })
    input.value?.select()
  })
}
function select(id: string) {
  choose(id)
  focus()
}
function visible() {
  nextTick(() => {
    const box = scroll.value
    const el = box?.querySelector<HTMLElement>('.expanded')
    if (!box || !el) return
    const a = el.getBoundingClientRect(),
      b = box.getBoundingClientRect()
    if (a.top < b.top || a.bottom > b.bottom)
      box.scrollTop += a.top - b.top - Math.max(10, Math.min(86, (b.height - a.height) / 2))
  })
}
function navigate(n: number) {
  step(n)
  focus()
}
function done() {
  if (!invalidMsg.value && values.value[current.value]) {
    review()
    focus()
  } else toast(invalidMsg.value || 'Enter a translation to review it.')
}
function insert(text: string) {
  const area = input.value
  if (!area) return
  area.setRangeText(text, area.selectionStart, area.selectionEnd, 'end')
  edit(area.value)
  area.focus()
}
function shortcut(e: KeyboardEvent) {
  if (e.isComposing || e.defaultPrevented) return
  const ctrl = e.metaKey || e.ctrlKey
  if (e.key === 'Escape') {
    if (menu.value) menu.value = ''
    else if (modal.value && !publishing.value) modal.value = ''
    else if (document.activeElement === search.value) {
      query.value = ''
      search.value.blur()
    } else input.value?.blur()
    return
  }
  if (modal.value || menu.value) return
  const typing = e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement
  if (ctrl && e.key === 's') {
    persist()
    toast(storageError.value ? 'Could not save locally' : 'Saved in this browser')
  } else if ((ctrl && ['f', 'k'].includes(e.key)) || (!typing && e.key === '/')) {
    search.value?.focus()
    search.value?.select()
  } else if (!typing && e.key === '?') open('help')
  else if (ctrl && e.key === 'z' && !typing) undo()
  else if (!list.value.length) return
  else if (e.key === 'Enter' && ctrl) done()
  else if (e.key === 'Enter' && !typing && e.target === document.body) focus()
  else if ((e.altKey || !typing) && ['ArrowDown', 'ArrowUp'].includes(e.key))
    navigate(e.key === 'ArrowDown' ? 1 : -1)
  else if (e.altKey && e.key.toLowerCase() === 's') suggest()
  else if (e.altKey && e.key.toLowerCase() === 'f') flag(current.value)
  else return
  e.preventDefault()
}
function outside(e: Event) {
  if (!(e.target as HTMLElement)?.closest('[data-menu]')) menu.value = ''
}
function onTab(e: StorageEvent) {
  if (e.key === 'kt:' + lang.value && e.newValue) receiveDraft()
}
let interval: ReturnType<typeof setInterval>
watch([current, file, filter, query, thinking, suggestions], visible, { flush: 'post' })
watch(modal, (value) => {
  if (value) menu.value = ''
})
onMounted(() => {
  connect()
  window.addEventListener('keydown', shortcut)
  window.addEventListener('pointerdown', outside)
  window.addEventListener('storage', onTab)
  interval = setInterval(() => {
    if (!document.hidden && user.value && !modal.value && !batch.value) sync()
  }, 120000)
  visible()
})
onUnmounted(() => {
  clearInterval(interval)
  window.removeEventListener('keydown', shortcut)
  window.removeEventListener('pointerdown', outside)
  window.removeEventListener('storage', onTab)
})
</script>
<template>
  <header>
    <div class="brand"><img src="/mark.svg" alt="" />Komunitin <span>Translate</span></div>
    <div class="languages">
      <span class="source-lang"><Flag lang="en-us" /> English</span><ArrowRight />
      <div class="menu-anchor" data-menu>
        <button class="target-lang" :disabled="!!batch || publishing" @click="toggle('language')">
          <Flag :lang="lang" />{{ languageName(lang) }}<ChevronDown />
        </button>
        <div v-if="menu === 'language'" class="popup language">
          <input v-model="langQuery" placeholder="Find a language or enter a code" />
          <div class="options">
            <button v-for="l in langs" :key="l" :class="{ lit: l === lang }" @click="changeLanguage(l)">
              <Flag :lang="l" />{{ languageName(l) }}<span>{{ l }}</span
              ><Check v-if="lang === l" />
            </button>
            <button
              v-if="supported(langQuery.toLowerCase()) && !langs.includes(langQuery.toLowerCase())"
              @click="changeLanguage(langQuery.toLowerCase())"
            >
              <Plus />{{ languageName(langQuery.toLowerCase()) }}
            </button>
          </div>
          <button class="add" @click="open('language')"><Plus />Add language</button>
        </div>
      </div>
    </div>
    <div class="head-actions">
      <button class="icon" title="Keyboard shortcuts (?)" @click="open('help')"><Keyboard /></button>
      <button class="quiet glossary" title="Terminology and glossary" @click="open('glossary')">
        <BookOpen /><span>Glossary</span>
      </button>
      <i class="divider"></i>
      <button
        v-if="!user"
        class="github"
        @click="
          () => {
            persist()
            requireLogin('GitHub collaboration')
          }
        "
      >
        <Git />Sign in with GitHub
      </button>
      <template v-else>
        <button
          class="github"
          :disabled="!!batch"
          @click="open(conflicts.length ? 'conflicts' : 'publish')"
        >
          <GitPullRequest />{{ remote?.pr ? 'Update PR' : 'Create PR'
          }}<b v-if="edited.length">{{ edited.length }}</b>
        </button>
        <button class="avatar" :title="user.login" @click="toggle('account')" data-menu>
          {{ user.login.slice(0, 2).toUpperCase() }}
        </button>
      </template>
      <div v-if="menu === 'account' && user" class="popup account" data-menu>
        <strong>@{{ user.login }}</strong>
        <a v-if="remote?.pr" :href="remote.pr.url" target="_blank" rel="noopener"
          >View PR #{{ remote.pr.number }}</a
        >
        <button
          :disabled="syncing"
          @click="
            () => {
              sync(true)
              menu = ''
            }
          "
        >
          <RefreshCw />Refresh from GitHub
        </button>
        <button @click="logout"><LogOut />Sign out</button>
      </div>
    </div>
  </header>
  <main :class="{ showPreview: mobile }">
    <section class="editor">
      <div class="tools">
        <div class="row heading">
          <h1>Strings</h1>
          <div class="menu-anchor" data-menu>
            <button class="quiet file" @click="toggle('files')">
              <FolderOpen />{{ sections[file] || 'All files' }}<ChevronDown />
            </button>
            <div v-if="menu === 'files'" class="popup files">
              <button
                v-for="(label, id) in { all: 'All files', ...sections }"
                :key="id"
                :class="{ lit: file === id }"
                @click="
                  () => {
                    file = String(id)
                    menu = ''
                  }
                "
              >
                <FileJson />{{ label }}<Check v-if="file === id" />
              </button>
            </div>
          </div>
          <div class="progress">
            <div class="row">
              <span
                ><strong>{{ total }}</strong> / {{ scope.length }} translated</span
              ><b>{{ progress }}%</b>
            </div>
            <div class="track"><div :style="{ width: progress + '%' }"></div></div>
          </div>
        </div>
        <div class="row toolbar">
          <label class="search"
            ><Search /><input
              placeholder="Search strings or keys"
              type="text"
              ref="search"
              v-model="query"
              @keydown.enter.prevent.stop="list.length && select(list[0])"
            /><button v-if="query" title="Clear search" @click="query = ''"><X /></button
            ><kbd v-else>/</kbd></label
          >
          <div class="menu-anchor" data-menu>
            <button class="outline filter" :class="{ lit: filter !== 'all' }" @click="toggle('filter')">
              <ListFilter /><span>{{ filter === 'all' ? 'Filter' : filters[filter] }}</span
              ><ChevronDown />
            </button>
            <div v-if="menu === 'filter'" class="popup filter-options">
              <button
                v-for="(text, id) in filters"
                :key="id"
                :class="{ lit: id === filter }"
                @click="
                  () => {
                    filter = id
                    menu = ''
                  }
                "
              >
                {{ text }}<span>{{ matched.filter((k) => includes(k, id)).length }}</span>
              </button>
            </div>
          </div>
          <button class="ai-btn" :disabled="!!batch" @click="open('bulk')"><Sparkles />AI translate</button>
        </div>
      </div>
      <div v-if="batch || conflicts.length || storageError || syncError" class="alerts">
        <button v-if="storageError" @click="download">Storage full · Download a backup</button>
        <button v-if="conflicts.length" @click="open('conflicts')">
          {{ conflicts.length }} conflicting edits · Resolve
        </button>
        <button v-if="syncError" @click="user ? sync(true) : connect()">{{ syncError }} · Retry</button>
        <button v-if="batch" @click="stop">
          <LoaderCircle class="spin" />Translating {{ batch.done }} of {{ batch.total }} · Stop
        </button>
      </div>
      <div class="strings" ref="scroll">
        <div v-if="!list.length" class="empty-state">
          <Search />
          <h2>No matching strings</h2>
          <p>Try a different search or filter.</p>
          <button
            class="outline"
            @click="
              () => {
                query = ''
                filter = 'all'
                file = 'all'
              }
            "
          >
            Clear filters
          </button>
        </div>
        <template v-for="id in list" :key="id">
          <div
            v-if="id !== current"
            v-memo="[
              id,
              values[id],
              issues[id],
              flagged.includes(id),
              edited.includes(id),
              ai.includes(id),
              includes(id, 'reviewed'),
              lang,
            ]"
            class="compact"
            role="button"
            tabindex="0"
            @keydown.enter.prevent.stop="select(id)"
            @keydown.space.prevent.stop="select(id)"
            @click="select(id)"
          >
            <div class="status">
              <Bookmark v-if="flagged.includes(id)" class="amber" fill="currentColor" />
              <TriangleAlert v-else-if="issues[id]" class="amber" :title="issues[id]" />
              <CheckCheck v-else-if="includes(id, 'reviewed')" class="green" />
              <Sparkles v-else-if="ai.includes(id)" class="violet" />
              <CheckCircle2 v-else-if="values[id]" class="green" />
              <CircleDashed v-else />
            </div>
            <div class="pair">
              <div>{{ source[id] }}</div>
              <span v-if="values[id]" dir="auto" :lang="lang">{{ values[id] }}</span><em v-else
                >Not translated</em
              >
            </div>
            <code>{{ id.startsWith('index.') ? bare(id) : id }}</code>
            <i v-if="edited.includes(id)" class="dot"></i>
          </div>
          <article class="expanded" v-else>
            <div class="row meta">
              <span class="active-dot"></span>
              <button class="key" title="See source references" @click="open('source')">
                <code>{{ key }}</code>
              </button>
              <span class="section-name">{{ sections[id.split('.')[0]] }}</span>
              <span class="spacer"></span>
              <button
                class="icon"
                title="Copy source into translation"
                @click="
                  () => {
                    edit(source[id])
                    focus()
                  }
                "
              >
                <Copy />
              </button>
              <button
                class="icon"
                :disabled="!edited.includes(id)"
                title="Restore original translation"
                @click="edit(base[id] || '')"
              >
                <RotateCcw />
              </button>
              <button
                class="icon"
                title="Flag for review (Alt + F)"
                :class="{ amber: flagged.includes(id) }"
                @click="flag(id)"
              >
                <Bookmark :fill="flagged.includes(id) ? 'currentColor' : 'none'" />
              </button>
            </div>
            <div class="source-text">{{ source[id] }}</div>
            <p v-if="isCes(id)" class="baseline">
              Komunitin · {{ source[baseline(id)] }}
              <template v-if="values[baseline(id)]">→ {{ values[baseline(id)] }}</template>
            </p>
            <div class="translation" :class="{ bad: invalidMsg }">
              <textarea
                :ref="(el) => (input = el as HTMLTextAreaElement)"
                :aria-label="'Translation for ' + key"
                :lang="lang"
                dir="auto"
                :value="values[id] || ''"
                placeholder="Enter translation…"
                @input="edit(($event.target as HTMLTextAreaElement).value)"
              ></textarea>
              <span>{{ values[id]?.length || 0 }}</span>
            </div>
            <div v-if="placeholders(source[id]).length" class="params row">
              <button
                v-for="v in new Set(placeholders(source[id]))"
                :key="v"
                :title="'Insert ' + v"
                @click="insert('{' + v + '}')"
              >
                {{ '{' + v + '}' }}
              </button>
            </div>
            <button v-if="invalidMsg || issues[id]" class="issue" @click="open('glossary')">
              <TriangleAlert />{{ invalidMsg || issues[id] }}
            </button>
            <div v-if="suggestions.length" class="suggestions">
              <button
                v-for="s in suggestions"
                :key="s"
                @click="
                  () => {
                    edit(s, true)
                    suggestions = []
                    focus()
                  }
                "
              >
                <Sparkles /><span dir="auto">{{ s }}</span
                ><ArrowDownToLine />
              </button>
            </div>
            <p class="issue" v-if="aiError">{{ aiError }}</p>
            <div class="row actions">
              <button class="suggest" :disabled="thinking || !!batch" @click="suggest">
                <LoaderCircle v-if="thinking" class="spin" /><Sparkles v-else />{{
                  thinking ? 'Thinking…' : suggestions.length ? 'More suggestions' : 'AI suggestions'
                }}
              </button>
              <span class="spacer"></span>
              <button class="primary" :disabled="!!invalidMsg || !values[id]?.trim()" @click="done">
                Review &amp; next<kbd>Ctrl <CornerDownLeft /></kbd>
              </button>
            </div>
          </article>
        </template>
      </div>
      <footer>
        <div class="row stepper">
          <button
            class="outline"
            :disabled="!list.length"
            title="Previous string (Alt + ↑)"
            @click="navigate(-1)"
          >
            <ArrowUp />
          </button>
          <button
            class="outline"
            :disabled="!list.length"
            title="Next string (Alt + ↓)"
            @click="navigate(1)"
          >
            <ArrowDown />
          </button>
          <span>{{ idx + 1 }} of {{ list.length }}</span>
        </div>
        <span class="spacer"></span>
        <button class="icon" title="Undo last edit" :disabled="!canUndo" @click="undo"><Undo2 /></button>
        <span class="saved"
          ><CloudCheck v-if="!syncing" /><RefreshCw v-else class="spin" />{{
            storageError ? 'Storage full' : syncing ? 'Syncing…' : 'Saved locally'
          }}</span
        >
        <div class="menu-anchor" data-menu>
          <button class="icon" title="More actions" @click="toggle('more')"><Ellipsis /></button>
          <div v-if="menu === 'more'" class="popup more">
            <button @click="open('source')"><CodeXml />Source references</button>
            <button @click="download"><Download />Export JSON files</button>
            <button @click="open('glossary')"><BookOpen />Glossary</button
            ><button @click="open('help')"><Keyboard />Keyboard shortcuts</button>
            <button
              v-if="user"
              @click="
                () => {
                  sync(true)
                  menu = ''
                }
              "
            >
              <RefreshCw />Refresh from GitHub
            </button>
          </div>
        </div>
      </footer>
    </section>
    <Preview
      @picked="
        () => {
          mobile = false
          focus()
        }
      "
    />
    <button class="mobile-switch" @click="mobile = !mobile">
      <Languages v-if="mobile" /><PanelRight v-else />{{ mobile ? 'Editor' : 'Preview' }}
    </button>
  </main>
  <Dialogs v-if="modal" />
  <div class="toast" role="status" v-if="notice">
    {{ notice }}<button title="Dismiss" @click="notice = ''"><X /></button>
  </div>
</template>
