// Run with NODE_DEBUG=timer to see Node's own trace of timer lists.
setTimeout(() => console.log('A (100 ms)'), 100);
setTimeout(() => console.log('B (100 ms)'), 100);
setTimeout(() => console.log('C (250 ms)'), 250);
