// Fill array<vec3f, 3> on the host: the WGSL element stride is 16 bytes, so element i starts at float index 4*i
const roundUp = (k, n) => Math.ceil(n / k) * k;
const stride = roundUp(16, 12);               // AlignOf(vec3f) = 16, SizeOf(vec3f) = 12
const data = new Float32Array((3 * stride) / 4);
const dirs = [[1, 2, 3], [4, 5, 6], [7, 8, 9]];
dirs.forEach((d, i) => data.set(d, i * (stride / 4)));
console.log(`stride=${stride} bytes=${data.byteLength} floats=${Array.from(data).join(',')}`);
const packed = new Float32Array(dirs.flat());  // the 12-byte-stride mistake
console.log(`packed element 1 read with stride 16 = ${Array.from(packed.slice(4, 7)).join(',')}`);
