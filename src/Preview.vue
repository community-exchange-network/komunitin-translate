<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted, watch, nextTick } from 'vue'
import {
  Smartphone,
  Monitor,
  Scan,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MousePointer2,
  Check,
  Maximize2,
  Minimize2,
  RefreshCw,
  CodeXml,
  Layers,
  LoaderCircle,
} from 'lucide-vue-next'
import { current, values, lang, uses, seenFor, menu, reveal, screens, modal, toast } from './desk'
import { ids, source, isCes, bare, invalid, type Messages } from './shared'
const emit = defineEmits<{ picked: [] }>()
let picked = ''
const iframe = ref<HTMLIFrameElement>()
const ready = ref(false)
const error = ref(false)
const device = ref('phone')
const canvas = ref<HTMLElement>()
const size = ref([600, 720])
const full = ref(false)
const inspect = ref(false)
const found = ref(0)
const screen = ref('')
const key = computed(() => bare(current.value))
const ces = computed(() => isCes(current.value))
const routes = computed(() => uses[key.value]?.screens ?? [])
const verified = computed(() =>
  [...seenFor(current.value)]
    .filter((s) => screens.includes(s))
    .sort((a, b) => {
      const rank = (s: string) =>
        s === 'TransactionList' && ['send', 'receive', 'move', 'topup'].includes(key.value)
          ? -1
          : routes.value.includes(s)
            ? routes.value.indexOf(s)
            : 999
      return rank(a) - rank(b)
    }),
)
const contexts = computed(() =>
  [
    ...new Set([
      ...verified.value,
      ...routes.value.filter((s) => ['Message', 'ProfileMenu', 'CommunityMenu'].includes(s)),
      ...routes.value,
    ]),
  ].filter((s) => !ces.value || !s.includes('Topup')),
)
const idx = computed(() => contexts.value.indexOf(screen.value))
const filter = ref('')
const visible = (s: string) => verified.value.includes(s)
const display = (s: string) =>
  s === 'Message'
    ? 'Notification'
    : s
        .replace('CreateTransactionTransfer', 'Move')
        .replace('CreateTransaction', '')
        .replace('TransactionList', 'Transfers')
        .replace('NeedList', 'Wants')
        .replace('OfferList', 'Offers')
        .replace('EditGroupSettings', 'Community settings')
        .replace('Group', 'Community')
        .replace('CreateTopup', 'Contribute')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
const options = computed(() =>
  [...new Set([...contexts.value, ...screens])].filter(
    (s) =>
      display(s).toLowerCase().includes(filter.value.toLowerCase()) && (!ces.value || !s.includes('Topup')),
  ),
)
const model = computed(() => {
  const messages: Messages = {}
  for (const id of ids) {
    if (isCes(id) && !ces.value) continue
    const text = values.value[id]
    if (bare(id) === key.value && id !== current.value) continue
    messages[bare(id)] = text && !invalid(id, text) ? text : source[id]
  }
  return messages
})
const frameSize = computed(() => {
  const [w, h] = size.value
  const desktop = device.value === 'desktop'
  const scale = desktop
    ? Math.min(1, (w - 32) / 1152, (h - 20) / 720)
    : Math.min(1, (w - 32) / 390, (h - 20) / 626)
  const width = desktop ? 1152 : 390
  const height = Math.min(desktop ? 1000 : 844, Math.round((h - 24) / scale))
  return { width, height, scale }
})
function push(force = false) {
  if (!ready.value) return
  iframe.value?.contentWindow?.postMessage(
    {
      from: 'translate',
      lang: lang.value,
      messages: model.value,
      screen: screen.value,
      key: key.value,
      picking: inspect.value,
      force,
    },
    location.origin,
  )
}
function jump(s: string) {
  menu.value = ''
  filter.value = ''
  screen.value = s
  found.value = 0
  push(true)
}
function cycle(dir: number) {
  const n = contexts.value.length
  if (n) jump(contexts.value[(Math.max(0, idx.value) + dir + n) % n])
}
function auto() {
  if (picked === current.value) {
    picked = ''
    push()
    return
  }
  screen.value = contexts.value[0] ?? 'Home'
  found.value = 0
  push(true)
}
let timeout: ReturnType<typeof setTimeout>
function loading() {
  ready.value = error.value = false
  clearTimeout(timeout)
  timeout = setTimeout(() => {
    if (!ready.value) error.value = true
  }, 14000)
}
function reset() {
  loading()
  if (iframe.value) iframe.value.src = iframe.value.src
}
function receive(ev: MessageEvent) {
  if (
    ev.origin !== location.origin ||
    ev.source !== iframe.value?.contentWindow ||
    ev.data?.from !== 'komunitin'
  )
    return
  const data = ev.data
  if (data.escape) {
    inspect.value = false
    full.value = false
  }
  if (data.ready) {
    ready.value = true
    error.value = false
    push(true)
  }
  if (data.screen && ready.value && screens.includes(data.screen)) screen.value = data.screen
  if (data.key === key.value) found.value = data.found
  if (data.failed) toast('Could not open this screen. Try another context.')
  if (data.pick) {
    const choices = ids.filter((id) => bare(id) === data.pick)
    const match = choices.find((id) => isCes(id) === ces.value) ?? choices[0]
    if (match) {
      picked = match === current.value ? '' : match
      inspect.value = false
      reveal(match)
      full.value = false
      emit('picked')
    }
  }
}
watch(ces, loading, { flush: 'sync' })
watch(current, auto, { immediate: true })
watch([model, lang, inspect], () => push())
function keyboard(e: KeyboardEvent) {
  if (e.key === 'Escape' || e.key === 'Esc') {
    full.value = false
    inspect.value = false
  }
  if (!modal.value && e.altKey && ['ArrowRight', 'ArrowLeft'].includes(e.key)) {
    e.preventDefault()
    cycle(e.key === 'ArrowRight' ? 1 : -1)
  }
}
const observer = new ResizeObserver(([entry]) => {
  if (entry.contentRect.width > 60 && entry.contentRect.height > 60)
    size.value = [entry.contentRect.width, entry.contentRect.height]
})
onMounted(() => {
  loading()
  window.addEventListener('message', receive)
  window.addEventListener('keydown', keyboard)
  observer.observe(canvas.value!)
})
onUnmounted(() => {
  clearTimeout(timeout)
  observer.disconnect()
  window.removeEventListener('message', receive)
  window.removeEventListener('keydown', keyboard)
})
function toggle() {
  menu.value = menu.value === 'screens' ? '' : 'screens'
  filter.value = ''
  nextTick(() => document.querySelector<HTMLInputElement>('.screen-search')?.focus())
}
</script>
<template>
  <section class="preview" :class="{ full }">
    <div class="preview-tools">
      <strong><i class="live" :class="{ waiting: !ready }"></i>Live preview</strong>
      <div class="switcher">
        <button title="Mobile preview" :aria-pressed="device === 'phone'" @click="device = 'phone'">
          <Smartphone />
        </button>
        <button title="Desktop preview" :aria-pressed="device === 'desktop'" @click="device = 'desktop'">
          <Monitor />
        </button>
      </div>
      <div class="row">
        <button
          class="icon"
          title="Pick a string from the preview (or Alt + click)"
          :class="{ lit: inspect }"
          @click="inspect = !inspect"
        >
          <Scan />
        </button>
        <button class="icon" title="Reload preview" @click="reset"><RefreshCw /></button>
        <button class="icon" :title="full ? 'Exit full screen' : 'Full screen'" @click="full = !full">
          <Minimize2 v-if="full" /><Maximize2 v-else />
        </button>
      </div>
    </div>
    <div class="canvas" ref="canvas">
      <div
        class="frame"
        :class="device"
        :style="{
          width: frameSize.width * frameSize.scale + 'px',
          height: frameSize.height * frameSize.scale + 'px',
        }"
      >
        <iframe
          ref="iframe"
          :key="String(ces)"
          :src="ces ? '/ces/index.html' : '/komunitin/index.html'"
          :width="frameSize.width"
          :height="frameSize.height"
          :style="{ transform: 'scale(' + frameSize.scale + ')' }"
          title="Komunitin app preview"
          allow="camera 'none'; geolocation 'none'; microphone 'none'"
          sandbox="allow-scripts allow-same-origin"
        />
        <div v-if="!ready" class="loading">
          <button v-if="error" class="outline" @click="reset"><RefreshCw />Retry preview</button>
          <template v-else><LoaderCircle class="spin" />Opening {{ ces ? 'CES' : 'Komunitin' }}…</template>
        </div>
      </div>
      <button v-if="inspect" class="inspect-tip primary" @click="inspect = false">
        <MousePointer2 />Click text to edit · Esc to exit
      </button>
    </div>
    <div class="preview-bottom">
      <div class="context-nav" data-menu>
        <button
          class="icon"
          title="Previous screen (Alt + ←)"
          :disabled="contexts.length < 2"
          @click="cycle(-1)"
        >
          <ChevronLeft />
        </button>
        <button class="select-screen" @click="toggle">
          <Layers />{{ display(screen) }} <ChevronDown />
        </button>
        <span>{{
          idx >= 0 ? idx + 1 + ' of ' + contexts.length : contexts.length ? 'Browsing' : 'No match'
        }}</span>
        <button
          class="icon"
          title="Next screen (Alt + →)"
          :disabled="contexts.length < 2"
          @click="cycle(1)"
        >
          <ChevronRight />
        </button>
        <div v-if="menu === 'screens'" class="popup screen-list">
          <input class="screen-search" placeholder="Find a screen…" v-model="filter" />
          <div class="options">
            <template v-for="(s, i) in options" :key="s">
              <small
                v-if="
                  !i ||
                  contexts.includes(options[i - 1]) !== contexts.includes(s) ||
                  visible(options[i - 1]) !== visible(s)
                "
                >{{
                  visible(s)
                    ? 'Seen in preview'
                    : contexts.includes(s)
                      ? 'Also referenced · may need interaction'
                      : 'Other screens'
                }}</small
              >
              <button :class="{ lit: screen === s }" @click="jump(s)">
                {{ display(s) }}<Check v-if="screen === s" />
              </button>
            </template>
            <p v-if="!options.length">No matching screens</p>
          </div>
        </div>
      </div>
      <button
        class="caption"
        @click="
          () => {
            full = false
            modal = 'source'
          }
        "
      >
        <CodeXml />{{
          !contexts.length
            ? 'No linked screen · View source'
            : found
              ? 'View source references'
              : 'Not visible in this state · View source'
        }}
      </button>
    </div>
  </section>
</template>
