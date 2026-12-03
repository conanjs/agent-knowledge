// calib.js (W3): calibration with the probe's 1 ms timer heartbeat and a requestAnimationFrame loop running. Run with --module.
globalThis.__manualFinish = true;
const { run } = await import('/lab/browser/calib-core.mjs');
await run({ variant: 'timer-hb+raf-loop', heartbeat: 'timer', rafLoop: true });
__finish();
