// Sum 1,000,000 small integers: packed array against holey array (same values, no actual holes left).
const median = (xs) => xs.sort((a, b) => a - b)[xs.length >> 1];
const N = 1_000_000;
const packed = []; for (let i = 0; i < N; i++) packed.push(i & 1023);
const holey = []; holey[N - 1] = 0; for (let i = 0; i < N; i++) holey[i] = i & 1023;
const preallocated = new Array(N); for (let i = 0; i < N; i++) preallocated[i] = i & 1023;
console.log('kinds: packed holey?', %HasHoleyElements(packed), '| holey holey?', %HasHoleyElements(holey), '| new Array(N) holey?', %HasHoleyElements(preallocated));
function sumPacked(a) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; }
function sumHoley(a) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; }  // separate copy: own feedback
function time(f, a) { for (let i = 0; i < 20; i++) f(a); const runs = []; for (let r = 0; r < 9; r++) { const t = process.hrtime.bigint(); f(a); runs.push(Number(process.hrtime.bigint() - t)); } return median(runs) / 1e6; }
for (let round = 0; round < 3; round++) console.log(`round ${round + 1}: packed ${time(sumPacked, packed).toFixed(2)} ms, holey ${time(sumHoley, holey).toFixed(2)} ms (median of 9 after 20 warm-up calls)`);
