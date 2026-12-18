# RxJS teardown lab

`rx-check.cjs` checks eleven RxJS behaviours used by `knowledge/rxjs/observable-subject-and-teardown.md` and
`knowledge/rxjs/observable-observer-and-subscriber.md`:
cold subscribe functions, teardown on unsubscribe/complete/error, `subject.subscribe(subscriber)` versus an
observer literal, synchronous versus asynchronous throws, an `async` subscribe function, a value sent to a
Subject before anyone subscribes, a cancel that lands while an async step is pending, the Subscriber that wraps an
observer object, adding to an already unsubscribed Subscription, a ReplaySubject, and `lastValueFrom`.

Run (pass the `node_modules` folder that holds `rxjs`):

```bash
node rx-check.cjs /path/to/project/node_modules
```

Output on 2026-12-18, RxJS 7.8.1, Node.js 24.22.1 (asynchronous lines print last):

```text
1 runs after create: 0
1 runs after 2 subscribes: 2
2 teardown after unsubscribe: true
2 teardown after complete: true
2 teardown after error: true
3 direct received: ["a"] subject observers left after outer unsubscribe: 0
3 literal received: ["a"] subject observers left after outer unsubscribe: 1
4 sync throw -> sync boom
5 unsubscribe throws: UnsubscriptionErrorImpl - finalizer.unsubscribe is not a function
6 hot subject received: ["late"]
7 teardown ran, acquired at that moment: false
8 observer.next got 1
8 observer.complete
8 callback param is the observer object itself: false | is a Subscriber: true
9 first teardown ran
9 teardown added after unsubscribe ran immediately
10 replay subject received: ["early","late"]
7 open() saw closed=true after await, released: 1
11 lastValueFrom resolved with c
4 async throw -> unhandledRejection: async boom
```

The script is `.cjs` because the repository's `package.json` sets `"type": "module"`.
