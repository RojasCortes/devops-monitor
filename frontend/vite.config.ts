import { ThemeInit } from '@once-ui-system/core/components/ThemeInit'
import react from '@vitejs/plugin-react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { style } from './src/theme/once-ui.config.ts'

const api = process.env.API_URL ?? 'http://localhost:3001'

/** Puts Once UI's theme script in the page head, so the page never flashes unstyled. */
const themeInit: Plugin = {
  name: 'once-ui-theme-init',
  transformIndexHtml: (html) =>
    html.replace('</head>', () => `${renderToStaticMarkup(createElement(ThemeInit, { config: style }))}</head>`),
}

export default defineConfig({
  plugins: [react(), themeInit],
  // The project's single .env. Only names starting with VITE_ reach the browser.
  envDir: '..',
  server: {
    port: 5175,
    strictPort: true,
    // Same origin in development, so the API does not need CORS.
    proxy: { '/api': api },
  },
  test: {
    environment: 'jsdom',
    // Node 25 has its own localStorage, which would hide the one from jsdom.
    execArgv: ['--no-experimental-webstorage'],
    setupFiles: './src/test/setup.ts',
    // It imports CSS files, which Node cannot load by itself.
    server: { deps: { inline: [/@once-ui-system/] } },
    // The same result whatever the developer's own .env says.
    env: { VITE_DEMO_PASSWORD: '' },
  },
})
