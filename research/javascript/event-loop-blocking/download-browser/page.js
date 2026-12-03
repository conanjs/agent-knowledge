// page.js (area download-browser): the script tools/browser-run.mjs runs (with --module --routes=download-browser/routes.mjs).
// All logic is in dlb-main.mjs; the case comes from the DLB_CASE environment variable through GET /dl/case.
globalThis.__manualFinish = true;
try {
  const m = await import('/lab/download-browser/dlb-main.mjs');
  await m.main();
} catch (e) {
  console.log(JSON.stringify({ area: 'download-browser', error: String(e && e.stack || e) }));
}
__finish();
