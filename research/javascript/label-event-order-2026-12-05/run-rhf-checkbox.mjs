// Usage: NODE_PATH=<folder with playwright@1.64.0, esbuild, react@18.3.1, react-dom@18.3.1, react-hook-form@7.56.0> node run-rhf-checkbox.mjs > out-rhf-checkbox.txt
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(process.env.NODE_PATH + '/');
const { chromium } = require('playwright');
const esbuild = require('esbuild');
const v = (p) => require(p + '/package.json').version;

const { outputFiles } = await esbuild.build({
  entryPoints: [fileURLToPath(new URL('./rhf-checkbox.jsx', import.meta.url))],
  bundle: true, write: false, format: 'iife', nodePaths: [process.env.NODE_PATH],
  define: { 'process.env.NODE_ENV': '"production"' }, jsx: 'automatic', logLevel: 'error',
});
const code = outputFiles[0].text;

const browser = await chromium.launch();
console.log(`chromium ${browser.version()}, react ${v('react')}, react-dom ${v('react-dom')}, react-hook-form ${v('react-hook-form')}, ${new Date().toISOString().slice(0, 10)}`);

async function open(cfg) {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('  pageerror:', e.message));
  await page.setContent(`<div id="root"></div><script>window.__cfg = ${JSON.stringify(cfg)};</script>`);
  await page.addScriptTag({ content: code });
  await page.waitForSelector('#agree');
  return page;
}
async function click(page, sel) {
  const b = await page.locator(sel).boundingBox();
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(50);
}
async function state(page) {
  return page.evaluate(() => `checked=${String(agree.checked).padEnd(5)} error="${document.getElementById('error').textContent}"`);
}

const sequenceA = [
  ['click label (tick)', '#agree-label'],
  ['click label (untick)', '#agree-label'],
  ['click outside', '#outside'],
  ['click label (tick)', '#agree-label'],
  ['click outside', '#outside'],
];
const sequenceB = [
  ['click Submit with the box empty', '#submit'],
  ['click label (tick)', '#agree-label'],
];

const runs = [
  ...['onSubmit', 'onBlur', 'onChange', 'onTouched', 'all'].map((mode) => ({ mode, wiring: 'spread' })),
  { mode: 'onBlur', wiring: 'trigger-on-change' },
  { mode: 'onBlur', wiring: 'trigger-keep-blur' },
];
for (const [name, seq] of [['A: tick, untick, click outside, tick again, click outside', sequenceA], ['B: submit empty, then tick', sequenceB]]) {
  console.log(`\nSequence ${name}`);
  for (const cfg of runs) {
    if (name.startsWith('B') && cfg.wiring !== 'spread') continue;
    const page = await open(cfg);
    console.log(`  mode=${cfg.mode} wiring=${cfg.wiring}`);
    for (const [label, sel] of seq) {
      await click(page, sel);
      console.log(`    ${label.padEnd(32)} ${await state(page)}`);
    }
    await page.close();
  }
}
console.log('\nSequence C: box focused, mouse held down on the label (state read before release), then released');
for (const wiring of ['trigger-on-change', 'trigger-keep-blur']) {
  for (const start of ['ticked', 'unticked']) {
    const page = await open({ mode: 'onBlur', wiring });
    await click(page, '#agree');                     // tick, focus the box
    if (start === 'unticked') await click(page, '#agree'); // untick, still focused
    console.log(`  mode=onBlur wiring=${wiring} start=${start}: ${await state(page)}`);
    const b = await page.locator('#agree-label').boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down(); await page.waitForTimeout(50);
    console.log(`    button held on label             ${await state(page)}`);
    await page.mouse.up(); await page.waitForTimeout(50);
    console.log(`    released                         ${await state(page)}`);
    await page.close();
  }
}
await browser.close();
