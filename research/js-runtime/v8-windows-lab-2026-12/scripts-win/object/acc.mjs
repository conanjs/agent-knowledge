const fast = (label, o) => console.log(label.padEnd(56), 'fast:', %HasFastProperties(o));
fast('{ get v() {} } (literal, one getter)', { get v() { return 1; } });
fast('{ a: 1, get v() {} }', { a: 1, get v() { return 1; } });
const o = { a: 1 }; Object.defineProperty(o, 'v', { get() { return 1; }, configurable: true, enumerable: true });
fast('{ a: 1 } then defineProperty(o, "v", { get })', o);
class C { get v() { return 1; } set v(x) {} m() {} }
fast('C.prototype (class with get v, set v, m)', C.prototype);
const d = {}; Object.defineProperties(d, { a: { get() { return 1; } }, b: { get() { return 2; } } });
fast('{} then defineProperties with two getters', d);
