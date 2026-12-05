import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'
import { rendererDevHost, rendererDevPort } from './src/shared/renderer-dev'

const basePolicy = [
  "default-src 'none'",
  "img-src 'self'",
  "font-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
]
const productionPolicy = [...basePolicy, "script-src 'self'", "style-src 'self'"].join('; ')
const developmentPolicy = [
  ...basePolicy,
  // React Refresh and Vite's style updates use inline content in development.
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  `connect-src 'self' ws://${rendererDevHost}:${rendererDevPort}`,
].join('; ')

export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    build: {
      license: { fileName: 'licenses/npm.md' },
    },
    server: {
      host: rendererDevHost,
      port: rendererDevPort,
      strictPort: true,
      cors: false,
      headers: { 'Content-Security-Policy': developmentPolicy },
    },
    resolve: {
      alias: {
        '@': resolve('src/renderer/src'),
      },
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'planner-production-csp',
        apply: 'build',
        transformIndexHtml: {
          order: 'post',
          handler: () => [{
            tag: 'meta',
            attrs: { 'http-equiv': 'Content-Security-Policy', content: productionPolicy },
            injectTo: 'head-prepend',
          }],
        },
      },
    ],
  },
})
