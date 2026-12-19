// WGSL §14.4: roundUp(k, n) = ceil(n / k) * k; member offset = roundUp(align, prevOffset + prevSize)
const roundUp = (k, n) => Math.ceil(n / k) * k;
const f32 = { align: 4, size: 4 }, i32 = { align: 4, size: 4 };
const vec2f = { align: 8, size: 8 }, vec3f = { align: 16, size: 12 };
const array = (e, n) => ({ align: e.align, size: n * roundUp(e.align, e.size), stride: roundUp(e.align, e.size) });
function struct(members) {
  let off = 0, align = 0; const offsets = [];
  members.forEach((m, i) => {
    if (i > 0) off = roundUp(m.align, off);
    offsets.push(off); off += m.size; align = Math.max(align, m.align);
  });
  return { align, size: roundUp(align, off), offsets };
}
const A = struct([f32, f32, vec2f, f32]);
const B = struct([vec2f, vec3f, f32, f32, A, vec3f, array(A, 3), i32]);
console.log(`A align=${A.align} size=${A.size}`);
console.log(`B offsets=${B.offsets.join(',')} align=${B.align} size=${B.size}`);
const v = array(vec3f, 8);
console.log(`array<vec3f,8> stride=${v.stride} size=${v.size}`);
