// worker.mjs: the worker-thread side of client.mjs (variants worker-ab, worker-json-clone, worker-json-summary).
//   ab            fetch + arrayBuffer(), then post the ArrayBuffer in the transfer list (moved, not copied)
//   json-clone    fetch + json(), then post the parsed object: structured clone, so the main thread deserializes it
//   json-summary  fetch + json(), then post only a small summary (the main thread receives a few bytes)
// The worker stays alive until the main thread terminates it, so its thread still exists when the main thread reads
// the per-thread CPU times.
import { parentPort, workerData } from 'node:worker_threads';

const { task, url } = workerData;
const r = await fetch(url);
if (task === 'ab') {
  const ab = await r.arrayBuffer();
  parentPort.postMessage({ ab }, [ab]);
} else {
  const obj = await r.json();
  const bytes = Number(r.headers.get('content-length'));
  if (task === 'json-clone') parentPort.postMessage({ obj, bytes });
  else parentPort.postMessage({ records: obj.length, bytes });
}
setInterval(() => {}, 1000); // keep alive until terminated
