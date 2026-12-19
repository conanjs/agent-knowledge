// Usage: node scripts/react-browser.mjs hydration|refs
// Bundles a client entry with esbuild (React development build), serves it from memory to
// headless system Edge (via playwright-core page.route, no server process), prints the console.
import { build } from 'esbuild'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { chromium } from 'playwright-core'
import React from 'react'

const mode = process.argv[2]
const entry = mode === 'hydration' ? 'react-only/hydration-client.jsx' : 'react-only/refs-client.jsx'
const bundle = (await build({
  entryPoints: [entry], bundle: true, write: false, format: 'iife', jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"development"' }, logLevel: 'silent',
})).outputFiles[0].text

const variants = mode === 'hydration' ? ['default', 'handlers', 'suppress'] : ['refs']
const browser = await chromium.launch({ channel: 'msedge', headless: true })
console.log(`node ${process.version}, NODE_ENV=${process.env.NODE_ENV}, react ${React.version}`)
console.log(`browser: ${browser.browserType().name()} ${browser.version()} (channel msedge)`)
for (const variant of variants) {
  let rootHtml = ''
  if (mode === 'hydration') {
    const { App } = await import('../react-only/hydration-app.mjs')
    rootHtml = renderToString(createElement(App, { suppress: variant === 'suppress' }))
  }
  const html = `<!doctype html><html><head><title>lab</title></head><body><div id="root">${rootHtml}</div>` +
    `<script>window.LAB=${JSON.stringify({ variant })}</script><script src="/client.js"></script></body></html>`
  console.log(`\n=== variant: ${variant}`)
  if (rootHtml) console.log(`server HTML inside #root: ${rootHtml}`)
  const page = await browser.newPage()
  page.on('console', (m) => console.log(`[console.${m.type()}] ${m.text().split('\n').slice(0, 6).join('\n    ')}`))
  page.on('pageerror', (e) => console.log(`[pageerror, uncaught] ${e.message.split('\n')[0]}`))
  await page.route('http://lab.test/**', (route) => {
    const url = route.request().url()
    if (url.endsWith('/client.js')) return route.fulfill({ contentType: 'text/javascript', body: bundle })
    return route.fulfill({ contentType: 'text/html', body: html })
  })
  await page.goto('http://lab.test/')
  await page.waitForTimeout(800)
  await page.close()
}
await browser.close()
