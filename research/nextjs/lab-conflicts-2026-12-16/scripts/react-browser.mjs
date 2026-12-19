// Usage: node scripts/react-browser.mjs transitions|transitions-19.2|transitions-suspense|transitions-suspense-19.2|compiler
// Copied from research/nextjs/lab-gaps-2026-12-16/scripts/react-browser.mjs and adapted.
// Bundles a react-only/ client with esbuild (React development build), serves it from memory to
// headless system Edge (via playwright-core page.route, no server process), clicks, prints the console.
//   transitions       react and react-dom 19.3.1
//   transitions-19.2  control: the same client bundled against react and react-dom 19.2.9 (npm aliases)
//   transitions-suspense[-19.2]  the same with react-only/transitions-suspense-client.jsx
//   compiler          compiler-parents.jsx is passed through babel-plugin-react-compiler first; the
//                     compiler's logger events and the compiled code are printed before the browser run
import { readFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { transformAsync } from '@babel/core'
import reactCompiler from 'babel-plugin-react-compiler'
import { chromium } from 'playwright-core'

const mode = process.argv[2]
const entry = mode === 'compiler' ? 'react-only/compiler-client.jsx'
  : mode.startsWith('transitions-suspense') ? 'react-only/transitions-suspense-client.jsx' : 'react-only/transitions-client.jsx'
const alias = mode.endsWith('-19.2') ? { react: 'react-19-2', 'react-dom': 'react-dom-19-2' } : {}

const compilerPlugin = {
  name: 'react-compiler',
  setup(b) {
    b.onLoad({ filter: /compiler-parents\.jsx$/ }, async (args) => {
      const src = await readFile(args.path, 'utf8')
      const result = await transformAsync(src, {
        filename: args.path, babelrc: false, configFile: false, parserOpts: { plugins: ['jsx'] },
        plugins: [[reactCompiler, {
          logger: {
            logEvent(_file, e) {
              const d = e.detail ?? {}
              const reason = d.reason ?? d.options?.reason ?? ''
              const desc = d.description ?? d.options?.description ?? ''
              const line = e.fnLoc?.start?.line ?? d.loc?.start?.line ?? d.options?.loc?.start?.line ?? ''
              console.log(`[compiler logger] ${e.kind}${e.fnName ? ` fn=${e.fnName}` : ''}${line ? ` line=${line}` : ''}` +
                `${reason ? ` reason="${reason}"` : ''}${desc ? ` description="${desc}"` : ''}`)
            },
          },
        }]],
      })
      console.log('\n=== compiled react-only/compiler-parents.jsx (babel output, before esbuild)\n' + result.code + '\n=== end of compiled code\n')
      return { contents: result.code, loader: 'jsx' }
    })
  },
}

const bundle = (await build({
  entryPoints: [entry], bundle: true, write: false, format: 'iife', jsx: 'automatic', alias,
  plugins: mode === 'compiler' ? [compilerPlugin] : [],
  define: { 'process.env.NODE_ENV': '"development"' }, logLevel: 'silent',
})).outputFiles[0].text

const browser = await chromium.launch({ channel: 'msedge', headless: true })
console.log(`node ${process.version}, NODE_ENV=${process.env.NODE_ENV}, mode ${mode}`)
console.log(`browser: ${browser.browserType().name()} ${browser.version()} (channel msedge)`)
const html = '<!doctype html><html><head><title>lab</title></head><body><div id="root"></div><script src="/client.js"></script></body></html>'
const page = await browser.newPage()
page.on('console', (m) => console.log(`[console.${m.type()}] ${m.text().split('\n').slice(0, 6).join('\n    ')}`))
page.on('pageerror', (e) => console.log(`[pageerror, uncaught] ${e.message.split('\n')[0]}`))
await page.route('http://lab.test/**', (route) => {
  if (route.request().url().endsWith('/client.js')) return route.fulfill({ contentType: 'text/javascript', body: bundle })
  return route.fulfill({ contentType: 'text/html', body: html })
})
await page.goto('http://lab.test/')
await page.waitForTimeout(300)
if (mode === 'compiler') {
  for (const id of ['clean', 'breaking', 'breaking-memo']) {
    console.log(`\n--- clicking #${id} 3 times (each click sets the parent's own state)`)
    for (let i = 0; i < 3; i++) { await page.click(`#${id}`); await page.waitForTimeout(100) }
    console.log(`--- button text now: ${await page.locator(`#${id}`).innerText()}`)
  }
} else {
  await page.click('#go')
  await page.waitForTimeout(2500)
  console.log(`final DOM: "${await page.locator('#a').innerText()}" / "${await page.locator('#b').innerText()}"`)
}
await page.close()
await browser.close()
