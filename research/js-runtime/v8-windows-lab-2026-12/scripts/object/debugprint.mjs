// What %DebugPrint says a value is; run through: grep -E '^##|^DebugPrint| - type:| - table:'
const show = (label, v) => { console.log('##', label); %DebugPrint(v); };
show('42', 42);
show('1.5', 1.5);
show('new Map([[1, 1]])', new Map([[1, 1]]));
show('new Proxy({ a: 1 }, {})', new Proxy({ a: 1 }, {}));
