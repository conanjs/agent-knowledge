// Run with --trace-normalization --trace-elements-transitions: does either flag print anything here?
const o = { a: 1, b: 2, c: 3 };
console.log('before delete o.b'); delete o.b; console.log('after delete o.b');
const a = [1, 2, 3];
console.log("before push(4.5), push('x')"); a.push(4.5); a.push('x'); console.log("after push(4.5), push('x')");
