const { Observable, Subject } = require(process.argv[2] + '/rxjs');
const log = (...a) => console.log(...a);

// 1. Cold: the subscribe function runs once per subscribe, not at creation.
let runs = 0;
const cold = new Observable((s) => { runs += 1; s.next(runs); return () => {}; });
log('1 runs after create:', runs);
cold.subscribe(); cold.subscribe();
log('1 runs after 2 subscribes:', runs);

// 2. Teardown runs on unsubscribe, complete and error.
for (const end of ['unsubscribe', 'complete', 'error']) {
  let torn = false;
  let inner;
  const o = new Observable((s) => { inner = s; return () => { torn = true; }; });
  const sub = o.subscribe({ error: () => {} });
  if (end === 'unsubscribe') sub.unsubscribe();
  if (end === 'complete') inner.complete();
  if (end === 'error') inner.error(new Error('x'));
  log('2 teardown after', end + ':', torn);
}

// 3. Forwarding forms: subject.subscribe(subscriber) vs subject.subscribe({ next: ... }).
for (const form of ['direct', 'literal']) {
  const subject = new Subject();
  const outer = new Observable((s) => {
    if (form === 'direct') subject.subscribe(s);
    else subject.subscribe({ next: (v) => s.next(v), error: (e) => s.error(e), complete: () => s.complete() });
  });
  const got = [];
  const sub = outer.subscribe((v) => got.push(v));
  subject.next('a');
  sub.unsubscribe();
  subject.next('b');
  log('3', form, 'received:', JSON.stringify(got), 'subject observers left after outer unsubscribe:', subject.observers.length);
}

// 4. Sync throw in the subscribe function reaches error(); a rejection after await does not.
new Observable(() => { throw new Error('sync boom'); }).subscribe({ error: (e) => log('4 sync throw ->', e.message) });
process.on('unhandledRejection', (e) => log('4 async throw -> unhandledRejection:', e.message));
new Observable(() => { (async () => { await null; throw new Error('async boom'); })(); }).subscribe({ error: (e) => log('4 async error() called:', e.message) });

// 5. Returning a Promise as teardown (an async subscribe function).
const asyncFn = new Observable(async () => {});
try { asyncFn.subscribe().unsubscribe(); log('5 unsubscribe ok'); } catch (e) { log('5 unsubscribe throws:', e.constructor.name, '-', e.errors?.[0]?.message ?? e.message); }

// 6. A Subject is hot: a value sent before anyone subscribes is lost.
{
  const subject = new Subject();
  const got = [];
  subject.next('early');
  subject.subscribe((v) => got.push(v));
  subject.next('late');
  log('6 hot subject received:', JSON.stringify(got));
}

// 7. Cancel while an async step is pending: teardown runs first, the async step must check a flag.
{
  let releaseCalls = 0;
  let closed = false;
  let acquired = false;
  let resolveAcquire;
  const pending = new Promise((r) => { resolveAcquire = r; });
  const o = new Observable((s) => {
    (async () => {
      acquired = await pending;
      if (closed) { if (acquired) releaseCalls += 1; log('7 open() saw closed=true after await, released:', releaseCalls); return; }
      s.next('connected');
    })().catch((e) => s.error(e));
    return () => { closed = true; if (acquired) releaseCalls += 1; log('7 teardown ran, acquired at that moment:', acquired); };
  });
  const sub = o.subscribe((v) => log('7 unexpected value', v));
  sub.unsubscribe();
  resolveAcquire(true);
}

// 8. The callback receives a Subscriber that wraps the observer object passed to subscribe().
{
  const { Subscriber } = require(process.argv[2] + '/rxjs');
  let inner;
  const observer = { next: (v) => log('8 observer.next got', v), complete: () => log('8 observer.complete') };
  const o = new Observable((s) => { inner = s; s.next(1); s.complete(); s.next(2); });
  o.subscribe(observer);
  log('8 callback param is the observer object itself:', inner === observer, '| is a Subscriber:', inner instanceof Subscriber);
}

// 9. Subscription as a container: add() after it was unsubscribed runs the new teardown at once.
{
  const { Subscription } = require(process.argv[2] + '/rxjs');
  const box = new Subscription();
  box.add(() => log('9 first teardown ran'));
  box.unsubscribe();
  box.add(() => log('9 teardown added after unsubscribe ran immediately'));
}

// 10. ReplaySubject replays values sent before anyone subscribed; Subject does not (see 6).
{
  const { ReplaySubject } = require(process.argv[2] + '/rxjs');
  const r = new ReplaySubject();
  r.next('early');
  const got = [];
  r.subscribe((v) => got.push(v));
  r.next('late');
  log('10 replay subject received:', JSON.stringify(got));
}

// 11. lastValueFrom subscribes, waits for complete and resolves with the last value only.
{
  const { lastValueFrom, of } = require(process.argv[2] + '/rxjs');
  lastValueFrom(of('a', 'b', 'c')).then((v) => log('11 lastValueFrom resolved with', v));
}
