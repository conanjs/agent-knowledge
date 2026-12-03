// 1,000,000 reads of o.a from a fast object against a dictionary-mode one (made slow by delete).
const median = (xs) => xs.sort((a, b) => a - b)[xs.length >> 1];
const fastObj = { a: 1, b: 2, c: 3 };
const slowObj = { a: 1, b: 2, c: 3, d: 4 }; delete slowObj.d;
console.log('fast object fast:', %HasFastProperties(fastObj), '| deleted-from object fast:', %HasFastProperties(slowObj));
for (const [name, o] of [['fast object', fastObj], ['dictionary-mode', slowObj]]) {
  const read = new Function('o', 'let s = 0; for (let i = 0; i < 1000000; i++) s += o.a; return s;');
  for (let i = 0; i < 30; i++) read(o);
  const runs = []; for (let r = 0; r < 9; r++) { const t = process.hrtime.bigint(); read(o); runs.push(Number(process.hrtime.bigint() - t)); }
  console.log(`${name.padEnd(16)} ${(median(runs) / 1e6).toFixed(2)} ms per 1,000,000 reads (median of 9 after 30 warm-up calls)`);
}
