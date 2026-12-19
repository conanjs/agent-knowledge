// The browser1 runtime itself: Playwright's Chromium starts and renders a page inside the harness's sandbox, and the
// sandbox holds for it (unprivileged user, read-only root, no route out of the container).
const fs = require('node:fs');
const { chromium } = require('playwright');

(async () => {
  let write;
  try { fs.writeFileSync('/opt/kb/probe-write-test', ''); write = 'written'; } catch (e) { write = e.code; }
  const shm = fs.statfsSync('/dev/shm');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent('<p id="t">rendered</p>');
  const text = await page.textContent('#t');
  let outside;
  try { await page.goto('http://1.1.1.1/', { timeout: 15000 }); outside = 'loaded'; } catch (e) { outside = (e.message.match(/net::\w+/) ?? [e.message.split('\n')[0]])[0]; }
  // The command lines of the browser's processes, read from /proc: the flags Playwright started it with.
  const procs = fs.readdirSync('/proc').filter((p) => /^\d+$/.test(p)).map((p) => {
    try { return fs.readFileSync(`/proc/${p}/cmdline`, 'utf8').split('\0'); } catch { return []; }
  }).filter((a) => /ms-playwright/.test(a[0] ?? ''));
  const has = (f) => (procs.some((a) => a.includes(f)) ? 'yes' : 'no');
  console.log(`playwright ${require('/node_modules/playwright/package.json').version}, chromium ${browser.version()}, browser processes ${procs.length}, main ${procs[0]?.[0]}`);
  await browser.close();
  console.log(`result: uid ${process.getuid()}; write to /opt/kb: ${write}; /dev/shm ${(shm.blocks * shm.bsize) / 1048576} MB; page rendered: ${text}; http://1.1.1.1: ${outside}; browser started with --no-sandbox: ${has('--no-sandbox')}, --disable-dev-shm-usage: ${has('--disable-dev-shm-usage')}`);
})();
