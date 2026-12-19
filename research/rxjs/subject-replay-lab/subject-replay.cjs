// Usage: node subject-replay.cjs <node_modules folder that has rxjs 7>
const path = require('path');
const { Subject, ReplaySubject, Subscriber } = require(path.join(process.argv[2], 'rxjs'));
const out = {};
const log = (key) => { out[key] = []; return (v) => out[key].push(v); };

// 1. Subject: value before subscribe is lost; two listeners both get later values.
{
  const s = new Subject(); const a = log('subject_A'); const b = log('subject_B');
  s.next('early');
  s.subscribe({ next: (v) => a(`A:${v}`) });
  s.subscribe({ next: (v) => b(`B:${v}`) });
  s.next('payment');
}
// 2. Subject snapshot: a listener added during next() is not called in that same round.
{
  const s = new Subject(); const r = log('snapshot');
  s.subscribe({ next: (v) => { r(`first:${v}`); if (v === 1) s.subscribe({ next: (w) => r(`late:${w}`) }); } });
  s.next(1); s.next(2);
}
// 3. Subject after complete / error: a late subscriber gets complete / error at once, no values.
{
  const s = new Subject(); const r = log('subject_after_complete');
  s.next('x'); s.complete();
  s.subscribe({ next: (v) => r(`next:${v}`), complete: () => r('complete') });
  const e = new Subject(); const r2 = log('subject_after_error');
  e.error(new Error('boom'));
  e.subscribe({ next: (v) => r2(`next:${v}`), error: (err) => r2(`error:${err.message}`) });
  const n = new Subject(); const r3 = log('next_after_complete');
  n.subscribe({ next: (v) => r3(`next:${v}`), complete: () => r3('complete') });
  n.complete(); n.next('ignored');
}
// 4. ReplaySubject(2): late subscriber gets the last 2, then new ones.
{
  const s = new ReplaySubject(2); const r = log('replay2');
  s.next('m1'); s.next('m2'); s.next('m3');
  s.subscribe({ next: (v) => r(v) });
  s.next('m4');
}
// 5. ReplaySubject() default: unbounded buffer.
{
  const s = new ReplaySubject(); const r = log('replay_default');
  for (let i = 1; i <= 5; i += 1) s.next(`m${i}`);
  s.subscribe({ next: (v) => r(v) });
}
// 6. ReplaySubject after complete: replays the buffer, then complete; next after complete ignored.
{
  const s = new ReplaySubject(); const r = log('replay_after_complete');
  s.next('connected'); s.next('payment'); s.complete(); s.next('ignored');
  s.subscribe({ next: (v) => r(`next:${v}`), complete: () => r('complete') });
}
// 7. Two frames in the same tick before the consumer subscribes (the relay gap).
{
  const plain = new Subject(); const replay = new ReplaySubject();
  const rp = log('gap_plain_subject'); const rr = log('gap_replay_subject');
  plain.next('payment'); replay.next('payment');   // arrives before the SSE side subscribes
  plain.subscribe({ next: rp }); replay.subscribe({ next: rr });
}
// 8. Passing a Subscriber to subject.subscribe reuses it (no wrapper); an object literal is wrapped.
{
  const s = new Subject(); const r = log('subscriber_reuse');
  const sub = new Subscriber({ next: () => {} });
  const returned = s.subscribe(sub);
  r(`returned===subscriber:${returned === sub}`);
  const literal = s.subscribe({ next: () => {} });
  r(`literal is Subscriber:${literal instanceof Subscriber}`);
}
console.log(JSON.stringify({ rxjs: require(path.join(process.argv[2], 'rxjs/package.json')).version, node: process.version, ...out }, null, 1));
