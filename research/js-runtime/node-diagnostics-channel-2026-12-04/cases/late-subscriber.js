// Subscribers added after a trace starts, and messages published with no subscriber.
const dc = require('node:diagnostics_channel');
const tc = dc.tracingChannel('lab.late');
const seen = [];
const handlers = { start: () => seen.push('start'), end: () => seen.push('end'), asyncStart: () => seen.push('asyncStart'), asyncEnd: () => seen.push('asyncEnd'), error: () => seen.push('error') };
(async () => {
  // A: no subscriber when the trace starts; subscribe while the promise is pending.
  const p = tc.tracePromise(async () => { await new Promise((r) => setTimeout(r, 10)); return 1; }, {});
  tc.subscribe(handlers);
  await p;
  console.log('A, subscribed after start:', JSON.stringify(seen.splice(0)));
  // B: the next trace, with the subscriber already there.
  await tc.tracePromise(async () => { await new Promise((r) => setTimeout(r, 10)); return 1; }, {});
  console.log('B, next trace:', JSON.stringify(seen.splice(0)));
  // C: subscribe to asyncEnd only, before the trace.
  tc.unsubscribe(handlers);
  const only = { asyncEnd: () => seen.push('asyncEnd') };
  tc.subscribe(only);
  await tc.tracePromise(async () => { await new Promise((r) => setTimeout(r, 10)); return 1; }, {});
  console.log('C, only asyncEnd subscribed before start:', JSON.stringify(seen.splice(0)), '| tc.hasSubscribers =', tc.hasSubscribers);
  tc.unsubscribe(only);
  // D: a plain channel: publish with no subscriber, then subscribe.
  const ch = dc.channel('lab.plain');
  console.log('D, hasSubscribers before:', ch.hasSubscribers);
  ch.publish({ n: 1 });
  ch.subscribe((m) => seen.push(`got ${m.n}`));
  ch.publish({ n: 2 });
  console.log('D, plain channel:', JSON.stringify(seen.splice(0)));
  // E: a subscriber that throws.
  const ch2 = dc.channel('lab.throws');
  process.on('uncaughtException', (e) => console.log('E, uncaughtException from subscriber:', e.message));
  ch2.subscribe(() => { throw new Error('subscriber failed'); });
  ch2.subscribe(() => console.log('E, second subscriber still ran'));
  ch2.publish({});
  console.log('E, publish() returned to the caller');
})();
