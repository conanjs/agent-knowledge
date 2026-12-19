// Usage: node scripts/d-click.mjs <url> <selector>
// Loads the page in headless system Edge, prints console messages and page errors,
// clicks the selector and prints its aria-expanded and whether a [role=dialog] exists.
import { chromium } from 'playwright-core'

const [url, selector] = process.argv.slice(2)
const browser = await chromium.launch({ channel: 'msedge', headless: true })
console.log(`browser: ${browser.browserType().name()} ${browser.version()} (channel msedge)`)
const page = await browser.newPage()
page.on('console', (m) => console.log(`[console.${m.type()}] ${m.text()}`))
page.on('pageerror', (e) => console.log(`[pageerror] ${e.message}`))
const res = await page.goto(url, { waitUntil: 'networkidle' })
console.log(`page: ${url} -> HTTP ${res.status()}`)
const t = page.locator(selector)
console.log(`before click: aria-expanded=${await t.getAttribute('aria-expanded')}, dialogs=${await page.locator('[role=dialog]').count()}`)
await t.click()
await page.waitForTimeout(500)
console.log(`after click: aria-expanded=${await t.getAttribute('aria-expanded')}, dialogs=${await page.locator('[role=dialog]').count()}`)
await browser.close()
