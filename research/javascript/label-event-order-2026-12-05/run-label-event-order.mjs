// Usage: NODE_PATH=<folder with playwright@1.64.0> node run-label-event-order.mjs > out-label-event-order.txt
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(process.env.NODE_PATH + '/');
const { chromium } = require('playwright');
const page_url = new URL('./label-event-order.html', import.meta.url).href;

const browser = await chromium.launch();
console.log(`chromium ${browser.version()}, playwright ${require('playwright/package.json').version}, ${new Date().toISOString().slice(0, 10)}`);

async function fresh() {
  const page = await browser.newPage();
  await page.goto(page_url);
  return page;
}
async function center(page, sel) {
  const b = await page.locator(sel).boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
}
async function clickAt(page, sel) { const [x, y] = await center(page, sel); await page.mouse.click(x, y); }
async function take(page) { const l = await page.evaluate(() => window.log.splice(0)); return l.map((s) => '  ' + s).join('\n'); }

const scenarios = [
  ['S1 explicit label, checkbox not focused, one real click on the label', async (p) => { await clickAt(p, '#explicit-label'); }],
  ['S2 explicit label, checkbox focused and checked, one real click on the label', async (p) => {
    await clickAt(p, '#explicit'); await take(p); await clickAt(p, '#explicit-label'); }],
  ['S3 explicit label, checkbox focused: mouse button held down (log read before mouseup)', async (p) => {
    await clickAt(p, '#explicit'); await take(p);
    const [x, y] = await center(p, '#explicit-label'); await p.mouse.move(x, y); await p.mouse.down();
    console.log('  -- while the button is still down:'); console.log(await take(p));
    await p.mouse.up(); console.log('  -- after mouseup:'); }],
  ['S4 implicit label (wraps the input), checkbox focused, click on the label text', async (p) => {
    await clickAt(p, '#implicit'); await take(p); await clickAt(p, '#implicit-text'); }],
  ['S5 explicit label with preventDefault() on the label click', async (p) => {
    await p.evaluate(() => window.blockLabel('click')); await clickAt(p, '#explicit-label'); }],
  ['S6 explicit label with preventDefault() on the label mousedown, checkbox focused', async (p) => {
    await p.evaluate(() => window.blockLabel('mousedown')); await clickAt(p, '#explicit'); await take(p); await clickAt(p, '#explicit-label'); }],
  ['S7 checkbox focused, click on the text field (ordinary focus move, for comparison)', async (p) => {
    await clickAt(p, '#explicit'); await take(p); await clickAt(p, '#name'); }],
  ['S8 checkbox focused, Space key pressed (keyboard, no mouse)', async (p) => {
    await clickAt(p, '#explicit'); await take(p); await p.keyboard.press('Space'); }],
];

for (const [title, run] of scenarios) {
  const p = await fresh();
  console.log(`\n${title}`);
  await run(p);
  console.log(await take(p));
  const st = await p.evaluate(() => ({ explicit: explicit.checked, implicit: implicit.checked, active: document.activeElement.id || document.activeElement.tagName }));
  console.log(`  => explicit.checked=${st.explicit} implicit.checked=${st.implicit} activeElement=${st.active}`);
  await p.close();
}
await browser.close();
