// T-206 part 5: what sits at a file offset of an ELF64 shared object: the byte there and the dynamic symbol that covers it.
// Usage: node elf-at.js <file> <hex file offset>   e.g. node elf-at.js /lib/x86_64-linux-gnu/libc.so.6 2650f
// The kernel's "traps: … in libc.so.6[<offset>,<base>+<size>]" line gives the offset into the file.
'use strict';
const fs = require('node:fs');
const [file, offHex] = process.argv.slice(2);
const off = BigInt('0x' + offHex);
const b = fs.readFileSync(file);
const u16 = (o) => b.readUInt16LE(o), u32 = (o) => b.readUInt32LE(o), u64 = (o) => b.readBigUInt64LE(o);
if (b.toString('latin1', 1, 4) !== 'ELF' || b[4] !== 2) throw new Error('not ELF64');
const phoff = Number(u64(0x20)), shoff = Number(u64(0x28)), phentsize = u16(0x36), phnum = u16(0x38), shentsize = u16(0x3a), shnum = u16(0x3c);
let vaddr = null;
for (let i = 0; i < phnum; i++) {
  const p = phoff + i * phentsize;
  if (u32(p) !== 1) continue; // PT_LOAD
  const pOff = u64(p + 8), pVaddr = u64(p + 16), pFilesz = u64(p + 32), flags = u32(p + 4);
  if (off >= pOff && off < pOff + pFilesz) {
    vaddr = off - pOff + pVaddr;
    console.log(`PT_LOAD offset 0x${pOff.toString(16)} vaddr 0x${pVaddr.toString(16)} filesz 0x${pFilesz.toString(16)} flags ${flags & 1 ? 'X' : '-'}${flags & 2 ? 'W' : '-'}${flags & 4 ? 'R' : '-'}`);
  }
}
console.log(`file offset 0x${off.toString(16)} -> vaddr 0x${vaddr.toString(16)}; byte there: 0x${b[Number(off)].toString(16)} (0xf4 is the x86 HLT instruction)`);
const hits = [];
for (let i = 0; i < shnum; i++) {
  const s = shoff + i * shentsize;
  if (u32(s + 4) !== 11) continue; // SHT_DYNSYM
  const symOff = Number(u64(s + 24)), symSize = Number(u64(s + 32)), link = u32(s + 40), ent = Number(u64(s + 56));
  const strOff = Number(u64(shoff + link * shentsize + 24));
  for (let o = symOff; o < symOff + symSize; o += ent) {
    const value = u64(o + 8), size = u64(o + 16);
    if (size > 0n && vaddr >= value && vaddr < value + size) {
      const n = u32(o); let e = strOff + n; while (b[e]) e++;
      hits.push(`${b.toString('latin1', strOff + n, e)} at 0x${value.toString(16)}, size 0x${size.toString(16)} (offset 0x${(vaddr - value).toString(16)} into it)`);
    }
  }
}
console.log('dynamic symbols covering it: ' + (hits.length ? hits.join('; ') : 'none'));
