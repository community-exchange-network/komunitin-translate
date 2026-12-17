import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
export default defineConfig({
  plugins: [vue()],
  build: {
    rolldownOptions: {
      output: { codeSplitting: { groups: [{ name: 'catalog', test: /src\/catalog\.json$/ }] } },
    },
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
        configure(proxy) {
          proxy.on('proxyReq', (req) => req.setHeader('Origin', 'http://127.0.0.1:8787'))
        },
      },
    },
    fs: {
      deny: [
        '**/.local/**',
        '**/.upstream/**',
        '**/.wrangler/**',
        '**/openai_key.txt',
        '**/*.pem',
        '**/.dev.vars*',
        '**/.env*',
        '**/.git/**',
      ],
    },
  },
})
