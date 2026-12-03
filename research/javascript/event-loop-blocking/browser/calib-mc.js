// calib-mc.js (W3): calibration with a MessageChannel heartbeat (no timer clamp) and a requestAnimationFrame loop. Run with --module.
globalThis.__manualFinish = true;
const { run } = await import('/lab/browser/calib-core.mjs');
await run({ variant: 'mc-hb+raf-loop', heartbeat: 'mc', rafLoop: true });
__finish();
