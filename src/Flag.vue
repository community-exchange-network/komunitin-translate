<script setup lang="ts">
import { Globe2 } from 'lucide-vue-next'
defineProps<{ lang: string }>()
</script>
<template>
  <svg v-if="lang === 'en-us'" class="flag" viewBox="0 0 24 16" aria-hidden="true">
    <rect width="24" height="16" fill="white" />
    <path
      stroke="#d64251"
      stroke-width="1.25"
      d="M0 .6h24M0 3.05h24M0 5.5h24M0 7.95h24M0 10.4h24M0 12.85h24M0 15.3h24"
    />
    <path fill="#33498a" d="M0 0h11v8.55H0z" />
    <path
      stroke="#fff"
      stroke-dasharray="1 1"
      stroke-width=".8"
      d="M1 1.3h9M2 2.8h8M1 4.3h9M2 5.8h8M1 7.3h9"
    />
  </svg>
  <span
    v-else-if="['es', 'fr', 'it', 'ca', 'de', 'nl', 'pt'].includes(lang)"
    :class="['flag', lang]"
  ></span>
  <Globe2 v-else />
</template>
