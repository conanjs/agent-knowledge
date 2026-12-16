// Usage: node scripts/browser.mjs <origin> <path> [selector]
// Loads one page in headless Chromium-based Edge (system install, via playwright-core),
// prints the browser's requests to /api/counter and the text of the selector after 3 s.
import { chromium } from 'playwright-core'

const [origin, path, selector = '#posts'] = process.argv.slice(2)
const peek = async () => (await (await fetch(`${origin}/api/counter?peek=1`)).json()).count

const browser = await chromium.launch({ channel: process.env.LAB_CHANNEL ?? 'msedge', headless: true })
console.log(`browser: ${browser.browserType().name()} ${browser.version()} (channel ${process.env.LAB_CHANNEL ?? 'msedge'})`)
const page = await browser.newPage()
const counterRequests = []
page.on('request', (r) => {
  if (r.url().includes('/api/counter')) counterRequests.push(`${r.method()} ${r.url()} (${r.resourceType()})`)
})
const countable = path.startsWith('/posts')
const before = countable ? await peek() : null
const response = await page.goto(origin + path, { waitUntil: 'networkidle' })
await page.waitForTimeout(3000)
const after = countable ? await peek() : null
console.log(`page: ${path} -> HTTP ${response.status()}`)
console.log(`text of ${selector} after hydration: ${await page.locator(selector).first().innerText()}`)
if (countable) {
  console.log(`data-source calls counted by the route handler during this page load: ${after - before} (counter ${before} -> ${after})`)
  console.log(`requests to /api/counter sent by the browser: ${counterRequests.length}`)
  for (const r of counterRequests) console.log(`  ${r}`)
}
await browser.close()
