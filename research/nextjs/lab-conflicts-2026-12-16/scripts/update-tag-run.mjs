// Usage: node scripts/update-tag-run.mjs <origin>
// Run 4 against `next start cache-app`. Calls updateTag('stamp') from five places and, for each,
// prints whether it threw (as the page, the Route Handler or the client reports it) and the cached
// stamp on "/" before and after: in the browser page itself (cases a to c), then from two fresh GETs.
// The server's own [lab] log lines are in the next start log.
import { chromium } from 'playwright-core'

const origin = process.argv[2]
const stampOf = (html) => (html.match(/id="stamp">([^<]*)</) ?? [])[1]
const getStamp = async () => {
  const r = await fetch(`${origin}/`)
  return `HTTP ${r.status}, stamp ${stampOf(await r.text())}`
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const after = async () => {
  console.log(`  GET / after (1): ${await getStamp()}`)
  await sleep(1000)
  console.log(`  GET / after (2, 1 s later): ${await getStamp()}`)
}

console.log('baseline, no updateTag call:')
console.log(`  GET / (1): ${await getStamp()}`)
await sleep(1000)
console.log(`  GET / (2, 1 s later): ${await getStamp()}`)

const browser = await chromium.launch({ channel: 'msedge', headless: true })
console.log(`browser: ${browser.browserType().name()} ${browser.version()} (channel msedge)`)
for (const [id, label] of [['a', '(a) Server Action bound to <form action>'], ['b', '(b) Server Function called directly from onClick'], ['c', '(c) the same call inside startTransition']]) {
  console.log(`\n${label}`)
  console.log(`  GET / before: ${await getStamp()}`)
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.log(`  [pageerror] ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error') console.log(`  [console.error] ${m.text()}`) })
  await page.goto(`${origin}/`, { waitUntil: 'networkidle' })
  console.log(`  in the browser, before click: #stamp=${await page.locator('#stamp').innerText()}`)
  const posts = []
  page.on('response', (r) => { if (r.request().method() === 'POST') posts.push(`POST ${r.url()} -> HTTP ${r.status()}`) })
  await page.click(`#${id}`)
  await sleep(2000)
  console.log(`  in the browser, 2 s after click: #stamp=${await page.locator('#stamp').innerText()}`)
  console.log(`  in the browser, #msg=${(await page.locator('#msg').innerText()) || '(empty)'}`)
  for (const p of posts) console.log(`  ${p}`)
  await page.close()
  await after()
}
await browser.close()

console.log('\n(d) Route Handler: POST /api/bump')
console.log(`  GET / before: ${await getStamp()}`)
const d = await fetch(`${origin}/api/bump`, { method: 'POST' })
console.log(`  POST /api/bump -> HTTP ${d.status}, body ${await d.text()}`)
await after()

console.log('\n(e) Server Component render: GET /render-call')
console.log(`  GET / before: ${await getStamp()}`)
const e = await fetch(`${origin}/render-call`)
const eHtml = await e.text()
console.log(`  GET /render-call -> HTTP ${e.status}, #render-result: ${(eHtml.match(/id="render-result">([^<]*)</) ?? [])[1] ?? '(not found in the HTML)'}`)
await after()
