<script setup lang="ts">
import { computed, ref, onMounted, watch, nextTick } from 'vue'
import {
  X,
  ArrowRight,
  ExternalLink,
  ArrowUpRight,
  Check,
  LoaderCircle,
  Sparkles,
  GitPullRequest,
  TriangleAlert,
} from 'lucide-vue-next'
import Git from './Git.vue'
import {
  source,
  glossary,
  cesTerms,
  guidelines,
  isCes,
  sections,
  languageName,
  bare,
  supported,
  fileName,
  type Messages,
} from './shared'
import {
  modal,
  pending,
  user,
  edited,
  conflicts,
  unsafe,
  issues,
  ai,
  remote,
  sync,
  syncing,
  syncError,
  publishing,
  base,
  current,
  values,
  query,
  filter,
  file,
  lang,
  changeLanguage,
  fill,
  blanks,
  resolve,
  uses,
  seenFor,
  version,
  reveal,
  persist,
  edit,
} from './desk'
const names: Messages = {
  language: 'Add a language',
  login: 'Sign in with GitHub',
  glossary: 'Terminology',
  help: 'Keyboard shortcuts',
  bulk: 'Translate empty strings',
  source: 'Source references',
  publish: 'Publish translations',
  conflicts: 'Conflicting translations',
  success: 'Translations published',
}
const hotkeys = [
  ['Focus search', 'Ctrl + K'],
  ['Edit current string', 'Enter'],
  ['Previous or next string', 'Alt + ↑ / ↓'],
  ['Review and advance', 'Ctrl + Enter'],
  ['Flag for review', 'Alt + F'],
  ['Get AI suggestions', 'Alt + S'],
  ['Previous or next screen', 'Alt + ← / →'],
  ['Pick text from preview', 'Alt + click'],
  ['Close menu or dialog', 'Esc'],
]
const code = ref('')
const locale = computed(() => code.value.trim().toLowerCase().replace('_', '-'))
const ces = ref(isCes(current.value))
const refs = computed(() => uses[bare(current.value)]?.refs)
const linked = computed(() => seenFor(current.value))
const equivalents = computed(() =>
  Object.keys(source).filter(
    (id) =>
      id !== current.value &&
      isCes(id) === ces.value &&
      values.value[id] &&
      source[id].trim().toLowerCase() === source[current.value].trim().toLowerCase(),
  ),
)
const files = computed(() => new Set(edited.value.map((id) => fileName(id, lang.value))))
const title = computed(() => names[modal.value])
const check = computed(() => edited.value.filter((k) => !!issues.value[k]))
const dialog = ref<HTMLDialogElement>()
const terms = computed(() => guidelines(lang.value, values.value, ces.value))
function close() {
  if (!publishing.value) modal.value = ''
}
function termSearch(s: string) {
  query.value = s.split(' / ')[0]
  filter.value = 'all'
  file.value = 'all'
  close()
}
function submit() {
  if (!user.value) {
    pending.value = 'AI translation'
    modal.value = 'login'
  } else fill()
}
function reset() {
  nextTick(() => {
    if (dialog.value) {
      dialog.value.scrollTop = 0
      dialog.value.querySelector<HTMLElement>('input,button')?.focus()
    }
  })
}
onMounted(() => {
  dialog.value?.showModal()
  reset()
})
watch(modal, reset)
</script>
<template>
  <dialog
    ref="dialog"
    :class="{ wide: ['glossary', 'source', 'publish', 'conflicts'].includes(modal) }"
    aria-labelledby="dialog-title"
    @cancel.prevent="close"
    @click.self="close"
  >
    <div class="dialog-body">
      <div class="dialog-heading row">
        <h2 id="dialog-title">{{ title }}</h2>
        <button class="icon" title="Close" @click="close"><X /></button>
      </div>
      <template v-if="modal === 'language'">
        <p>
          Enter a language code such as <code>pt-br</code> or <code>sv</code>. Existing translations will
          load from GitHub after sign-in. New languages start blank.
        </p>
        <input
          v-model="code"
          placeholder="Language code"
          aria-label="Language code"
          @keydown.enter="changeLanguage(locale)"
        />
        <p v-if="code">
          {{
            supported(locale)
              ? languageName(locale)
              : 'Choose a valid target language. US English is the source.'
          }}
        </p>
        <button class="primary end" :disabled="!supported(locale)" @click="changeLanguage(locale)">
          Open language <ArrowRight />
        </button>
      </template>
      <template v-if="modal === 'login'">
        <p>
          {{ pending || 'This feature' }} requires a GitHub account. Your drafts stay in this browser when
          you sign in.
        </p>
        <p>
          Sign in to load the shared language branch, get AI suggestions and submit changes to one pull
          request per language. Publishing is always a separate step.
        </p>
        <a class="github end" href="/api/login" @click="persist"><Git />Continue with GitHub</a>
      </template>
      <template v-if="modal === 'help'">
        <div class="shortcut" v-for="[label, combo] in hotkeys" :key="label">
          {{ label }}<kbd>{{ combo }}</kbd>
        </div>
        <a class="link" href="/preview-source.zip" download>Komunitin preview source (AGPL v3)</a>
        <p>
          Drafts and review marks are stored per language on this device. Publish changes to share them. Use
          the footer menu to export a backup.
        </p>
      </template>
      <template v-if="modal === 'glossary'">
        <div class="tabs">
          <button :class="{ lit: !ces }" @click="ces = false">Komunitin</button
          ><button :class="{ lit: ces }" @click="ces = true">CES overrides</button>
        </div>
        <div v-if="equivalents.length && ces === isCes(current)" class="equivalents">
          <h3>Other translations of “{{ source[current] }}”</h3>
          <div class="row" v-for="id in equivalents" :key="id">
            <button class="quiet" title="Open string" @click="reveal(id)">
              <code>{{ id }}</code
              ><ArrowUpRight />
            </button>
            <span dir="auto">{{ values[id] }}</span><button
              class="quiet"
              @click="() => {
                edit(values[id])
                close()
              }"
            >
              Use this
            </button>
          </div>
        </div>
        <p v-if="ces">
          CES records social exchanges. Describe what the person received or provided, with the opposite
          direction to the movement of units. Avoid financial terms and preserve the distinction from the
          default app.
        </p>
        <p v-else>
          Use inclusive language and the send and receive metaphor. Avoid “pay”, “money”, “payer” and
          “payee”. Refer to people as members and their wallets as accounts.
        </p>
        <p>
          Choose a term to find related strings. Checks use the project glossary or existing short
          translations. Inflections and context need human review.
        </p>
        <div class="term-grid labels">
          <strong>{{ ces ? 'Default' : 'English' }}</strong
          ><strong>{{ ces ? 'CES' : 'Meaning' }}</strong
          ><strong>{{ languageName(lang) }}</strong>
        </div>
        <template v-if="ces">
          <button class="term-grid" v-for="[term, word] in cesTerms" :key="term" @click="termSearch(word)">
            <b>{{ term }}</b
            ><span>{{ word }}</span
            ><span>{{ terms.find((t) => t.word === word)?.use || '—' }}</span>
          </button>
        </template>
        <template v-else>
          <button class="term-grid" v-for="g in glossary" :key="g.term" @click="termSearch(g.term)">
            <b>{{ g.term }}</b
            ><span>{{ g.definition }}</span
            ><span>{{
              g.values[lang.split('-')[0]] || terms.find((t) => t.word === g.term)?.use || '—'
            }}</span>
          </button>
        </template>
        <a
          class="link"
          :href="
            'https://github.com/community-exchange-network/komunitin/blob/' +
            version +
            '/app/src/i18n/' +
            (ces ? 'flavors/ces/' : '') +
            'README.md'
          "
          target="_blank"
          rel="noopener"
          >Full guidelines<ExternalLink
        /></a>
      </template>
      <template v-if="modal === 'source'">
        <code>{{ current }}</code>
        <h3>{{ source[current] }}</h3>
        <p v-if="linked.length">
          Seen on {{ linked.length }} sample screens. The screen picker also lists possible uses inside
          shared components.
        </p>
        <p v-else>
          The sample data did not show this string. It may require a particular account, interaction or
          error state.
        </p>
        <p v-if="!refs.length">
          No static reference found in this version. This key may be unused or constructed at runtime.
        </p>
        <a
          class="ref"
          v-for="(r, i) in refs"
          :key="i"
          :href="
            'https://github.com/community-exchange-network/komunitin/blob/' +
            version +
            '/app/' +
            (r.file.startsWith('../') ? r.file.slice(3) : 'src/' + r.file) +
            '#L' +
            r.line
          "
          target="_blank"
          rel="noopener"
          ><b>{{ r.file }} · {{ r.line }} <ArrowUpRight /></b><code>{{ r.text }}</code></a
        >
      </template>
      <template v-if="modal === 'bulk'">
        <p v-if="blanks.length">
          Generate <b>{{ blanks.length }} {{ languageName(lang) }} drafts</b> for
          {{ sections[file] || 'all files' }}, including strings outside the search results. Existing
          translations stay unchanged.
        </p>
        <p v-else>Every string in {{ sections[file] || 'this language' }} has a translation.</p>
        <p v-if="blanks.length">
          OpenAI receives source strings, terminology guidelines and examples from the current translation.
          Drafts are saved locally in batches. Review them using the AI drafts filter.
        </p>
        <button class="primary end" :disabled="!blanks.length || syncing" @click="submit">
          <Sparkles />{{ user ? 'Generate drafts' : 'Sign in to translate' }}
        </button>
      </template>
      <template v-if="modal === 'publish'">
        <p>
          Share <b>{{ edited.length }} local changes</b> for {{ languageName(lang) }} in
          {{ remote?.pr ? 'pull request #' + remote.pr.number : 'a new draft pull request' }} on
          <b>community-exchange-network/komunitin</b>. Your GitHub username will appear in the commit
          message.
        </p>
        <p v-if="remote && !Object.keys(remote.values).length">
          This language is new. A maintainer will need to register its locale loaders in Komunitin before
          release.
        </p>
        <p v-if="ai.length || check.length" class="issue">
          <TriangleAlert />{{ ai.length }} AI drafts · {{ check.length }} changes with warnings. Review
          before publishing.
        </p>
        <p v-if="unsafe.length" class="issue">
          Fix {{ unsafe.length }} syntax or placeholder issues to continue.
        </p>
        <div v-for="path in files" :key="path">
          <strong class="path">{{ path }}</strong>
          <button
            v-for="id in edited.filter((k) => fileName(k, lang) === path)"
            class="change"
            :key="id"
            @click="reveal(id)"
          >
            <code>{{ bare(id) }}</code
            ><span>{{ base[id] || '—' }}</span
            ><ArrowRight /><b>{{ values[id] || 'Remove translation' }}</b>
          </button>
        </div>
        <p v-if="!edited.length">No unpublished changes. Review marks and flags stay on this device.</p>
        <p v-if="syncError">{{ syncError }}</p>
        <div class="row modal-actions">
          <button class="quiet" :disabled="syncing" @click="sync(true)">Refresh from GitHub</button>
          <button
            class="primary"
            :disabled="!!unsafe.length || syncing || !edited.length || !remote"
            @click="sync(true, true)"
          >
            <LoaderCircle v-if="syncing" class="spin" /><GitPullRequest v-else />{{
              remote?.pr ? 'Update PR' : 'Create draft PR'
            }}
          </button>
        </div>
      </template>
      <template v-if="modal === 'conflicts'">
        <p>Another translator updated these strings. Choose which version to keep before publishing.</p>
        <div v-for="id in conflicts" :key="id" class="conflict">
          <code>{{ id }}</code>
          <h3>{{ source[id] }}</h3>
          <button @click="resolve(id, false)"><strong>Use GitHub</strong>{{ base[id] || 'Empty' }}</button>
          <button @click="resolve(id, true)"><strong>Keep mine</strong>{{ values[id] || 'Empty' }}</button>
        </div>
        <button class="primary end" v-if="!conflicts.length" @click="modal = 'publish'">
          Review changes
        </button>
      </template>
      <template v-if="modal === 'success'">
        <p><Check class="green" /> Your changes are on the shared {{ languageName(lang) }} branch.</p>
        <a v-if="remote?.pr" class="github end" :href="remote.pr.url" target="_blank" rel="noopener"
          ><Git />View PR #{{ remote.pr.number }}<ExternalLink
        /></a>
      </template>
    </div>
  </dialog>
</template>
