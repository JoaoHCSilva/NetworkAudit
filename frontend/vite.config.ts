import path from 'node:path'
import { fileURLToPath, URL } from 'node:url'

import { defineConfig, normalizePath } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import vueDevTools from 'vite-plugin-vue-devtools'
import tailwindcss from '@tailwindcss/vite'

const backendWatchDirs = [
  path.resolve(import.meta.dirname, '../routes'),
  path.resolve(import.meta.dirname, '../app'),
  path.resolve(import.meta.dirname, '../app.ts'),
].map(normalizePath)

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    vueJsx(),
    vueDevTools(),
    tailwindcss(),
    {
      name: 'backend-full-reload',
      configureServer(server) {
        server.watcher.add(backendWatchDirs)

        let timer: ReturnType<typeof setTimeout> | undefined
        const onChange = (file: string) => {
          const normalized = normalizePath(file)
          const isBackendFile = backendWatchDirs.some(
            (dir) => normalized === dir || normalized.startsWith(`${dir}/`),
          )
          if (!isBackendFile) return

          clearTimeout(timer)
          timer = setTimeout(() => {
            server.ws.send({ type: 'full-reload', path: '*' })
          }, 350)
        }

        server.watcher.on('change', onChange)
        server.watcher.on('add', onChange)
      },
    },
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    proxy: {
      '/api': 'http://localhost:3002',
      '/resolvedns': 'http://localhost:3002',
    },
  },
})
