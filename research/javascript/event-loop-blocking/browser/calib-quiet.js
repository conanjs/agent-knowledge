// calib-quiet.js (W3): calibration with no heartbeat and no requestAnimationFrame loop: only the PerformanceObservers watch,
// so the page renders only when something changes (tests LoAF entries for tasks that need no rendering). Run with --module.
globalThis.__manualFinish = true;
const { run } = await import('/lab/browser/calib-core.mjs');
await run({ variant: 'observers-only', heartbeat: 'none', rafLoop: false });
__finish();
