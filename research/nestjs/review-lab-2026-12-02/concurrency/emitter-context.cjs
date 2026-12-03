const { AsyncLocalStorage, AsyncResource } = require('node:async_hooks');
const { EventEmitter } = require('node:events');
const als = new AsyncLocalStorage();
const shared = new EventEmitter();
let fire;
const outside = new Promise((r) => { fire = r; });
// a "request" registers listeners, but the emit happens later from code started outside any run()
als.run({ requestId: 'req-1' }, () => {
  shared.once('a', () => console.log('listener registered in run(), emitted outside run():', als.getStore()?.requestId));
  shared.once('b', AsyncResource.bind(() => console.log('same, wrapped in AsyncResource.bind:', als.getStore()?.requestId)));
  shared.once('c', () => console.log('listener registered in run(), emitted inside run():', als.getStore()?.requestId));
  shared.emit('c');
});
setTimeout(() => { shared.emit('a'); shared.emit('b'); }, 10);
