// Usage: node scripts/nav-click.mjs <url> <selector>
// Adapted from research/nextjs/lab-gaps-2026-12-16/scripts/d-click.mjs.
// Loads the page in headless system Edge, prints the clicked element's outerHTML, sets a marker on
// window, clicks the selector, and reports the new URL, the #target text, whether the marker survived
// (it does not survive a full page load) and every request made after the click.
import { chromium } from 'playwright-core'

const [url, selector] = process.argv.slice(2)
const browser = await chromium.launch({ channel: 'msedge', headless: true })
console.log(`browser: ${browser.browserType().name()} ${browser.version()} (channel msedge)`)
const page = await browser.newPage()
page.on('console', (m) => console.log(`[console.${m.type()}] ${m.text()}`))
page.on('pageerror', (e) => console.log(`[pageerror] ${e.message}`))
const res = await page.goto(url, { waitUntil: 'networkidle' })
console.log(`page: ${url} -> HTTP ${res.status()}`)
const el = page.locator(selector)
console.log(`clicked element: ${await el.evaluate((n) => n.outerHTML)}`)
await page.evaluate(() => { window.__labMarker = 'set before click' })
const after = []
page.on('request', (r) => after.push(`${r.method()} ${r.url()} (resourceType=${r.resourceType()}, rsc header=${r.headers()['rsc'] ?? 'none'})`))
await el.click()
await page.waitForSelector('#target', { timeout: 10000 })
await page.waitForTimeout(300)
console.log(`after click: url=${page.url()}`)
console.log(`after click: #target text=${await page.locator('#target').innerText()}`)
console.log(`after click: window.__labMarker=${await page.evaluate(() => window.__labMarker ?? 'undefined (full page load)')}`)
console.log(`requests after the click: ${after.length}`)
for (const r of after) console.log(`  ${r}`)
await browser.close()
