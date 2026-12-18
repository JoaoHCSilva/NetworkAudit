import path from 'node:path'
import { fileURLToPath, URL } from 'node:url'

import { defineConfig, normalizePath } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueJsx from '@vitejs/plugin-vue-jsx'
import tailwindcss from '@tailwindcss/vite'

const backendWatchDirs = [
  path.resolve(__dirname, '../routes'),
  path.resolve(__dirname, '../app'),
  path.resolve(__dirname, '../app.ts'),
].map(normalizePath)

export default defineConfig({
  plugins: [
    vue(),
    vueJsx(),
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
          // aguarda o nodemon reiniciar o Express antes de recarregar o navegador
          timer = setTimeout(() => {
            server.ws.send({ type: 'full-reload', path: '*' })
          }, 300)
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
      '/resolvedns': `http://localhost:${process.env.PORT}`, // ajuste para a porta do seu Express (3000 ou 3002)
    },
  },
})