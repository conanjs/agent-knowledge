console.log(`node ${process.version}, V8 ${process.versions.v8}, ${process.arch}; flags: ${process.execArgv.join(' ')}`);
// One allocation site (the object literal in makeNode) whose objects almost all survive.
const list = [];
function makeNode(i) { return { i, next: null }; }
for (let i = 0; i < 3_000_000; i++) list.push(makeNode(i));
const last = list[list.length - 1];   // allocated last, after the loop got hot and optimized
console.log(`last object pushed in the hot loop: young=${%InYoungGeneration(last)}`);
