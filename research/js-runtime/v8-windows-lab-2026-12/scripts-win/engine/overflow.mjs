function hashGrow(s) { let h = 0; for (let i = 0; i < s.length; i++) h = h * 31 + s.charCodeAt(i); return h; }
function hashInt32(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return h; }
const short = 'abc', long = 'a'.repeat(40);
for (let i = 0; i < 1e5; i++) { hashGrow(short); hashInt32(short); } // trained on short keys only
hashGrow(long); hashInt32(long); // one long key arrives
for (let i = 0; i < 1e5; i++) { hashGrow(short); hashInt32(short); }
console.log('hashGrow(long) is a small integer:', %IsSmi(hashGrow(long)), '| hashInt32(long) is a small integer:', %IsSmi(hashInt32(long)));
