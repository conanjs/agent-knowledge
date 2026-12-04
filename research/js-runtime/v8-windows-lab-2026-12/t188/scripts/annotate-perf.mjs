// annotate-perf.mjs (T-188): T-152's annotate.mjs with Linux perf input in place of V8 --prof ticks. The
// classification (REG ... classify(), CLASSES) is T-152's text except one added stub rule (marked "T-188 fix",
// 2026-12-04: stub jumps that T-152's rule classed `rest`); what changed besides: this header, the input reader (two
// modes, below) and the LBR attribution after the tick attribution. A "tick" below is one perf sample.
// Run (in ~/t188): node annotate-perf.mjs <cyc|lbr> <build-label> <node-binary> <nm.txt> <cage-offsets|none> <out-prefix> <file>...
//   cyc  files are `perf script -F ip,dso -G` exports of `perf record -e cycles:u -c 500009` runs: one sample per
//        line, "<ip> (<dso>)". Selection, classes and the exact / shifted attribution are T-152's.
//   lbr  files are `perf script -F brstack` exports of `perf record -e cycles:u -c 2000003 -j any,u` runs: per
//        sample the last 32 taken branches, newest first, "0x<from>/0x<to>/<P|M>/-/-/<cycles>/...". Two neighbouring
//        entries bound one straight-line block that ran: from the older entry's target to the newer entry's source,
//        and the newer entry's cycle count is the core cycles between the two branches (no skid: the processor
//        records it with the branch). Each sample counts once: a block's cycles count as a fraction of its sample's
//        window (all its complete blocks), and the means over samples estimate shares of time and instructions per
//        cycle (summing raw cycles would give windows of slow blocks, such as a division loop, more weight; the raw
//        sums are kept in the JSON). Functions are selected by that time (95 % of the C++ time, at most 120); a block
//        that cannot be one straight line (it ends on a non-branch, or holds a jmp, call or ret before its end: an
//        LBR entry is missing) is left out and counted. Each block is classified with T-152's classes; reported per
//        class: instructions per cycle, and time three ways: blocks made only of cage-base instructions (low
//        bound), every block with one (high bound), and each block's cycles split over its instructions by count
//        (an assumption: the processor does not report how a block's cycles divide among its instructions).
// Original header of annotate.mjs follows.
// annotate.mjs (T-152, phase A2): instruction-level attribution of V8 --prof ticks inside the node binary's C++
// functions, written because installing perf was not possible in this session (`perf annotate` stand-in).
// Run (in ~/t152): node annotate.mjs <build-label> <node-binary> <nm.txt> <cage-offsets|none> <out-prefix> <log>...
//   cage-offsets: comma-separated thread-local offsets from %fs of the cage bases, for E9n
//   0xffffffffffffff28 (MainCage::base_, TLS symbol value 0x108 in a 0x1e0-byte TLS block) and 0xffffffffffffff20
//   (ExternalCodeCompressionScheme::base_, 0x100); "none" for E9c, which has no cage (the negative control).
// Writes <out-prefix>.json (per function and per class tick counts) and <out-prefix>.excerpts.txt.
//
// Classes, given to every instruction of each selected function (objdump -d of the function's nm range):
//   cage-tls       reads %fs at a cage offset (mov %fs:(%r12),%rax or add %fs:(%r12),%rbx), offset from a
//                  `mov $imm,%reg` in the same function or an immediate
//   cage-setup     mov $<cage offset>,%reg, and mov $0x0,%reg that loads the (undefined, weak) address of the
//                  thread-local init function that the init check tests
//   cage-check     test %Z,%Z and the conditional jump after it, where Z holds that weak address (GCC's thread_local
//                  wrapper: `if (&init_fn) init_fn();`), when the guarded code reads a cage base
//   cage-stub      the jmp back of an out-of-line stub that the init check jumps to (mov %fs:..; jmp back, or
//                  add; jmp back, or reload offset; mov %fs:..; jmp back); the stub's other instructions keep their class
//   cage-add       add or lea that combines a register known (must-analysis over the function's control flow) to
//                  hold the cage base with a compressed value
//   cage-spill     a store of the cage offset or of the weak address to a stack slot, or a reload from that slot
//                  (large functions keep the offset on the stack: mov -0x98(%rbp),%rax; mov %fs:(%rax),%rsi)
//   cage-call      a call to an out-of-line pointer-compression helper (by its nm name: CompressionScheme,
//                  PtrComprCageBase or MainCage); the helper's own instructions are classified like any function
//   cage-callpath  the never-taken call path of the init check (spills, call 0, reloads, up to the first join
//                  point); ticks here would mean the path runs
// A check also counts when its test register is not traced but the je falls through to `call 0` (only an undefined
// weak symbol, the thread_local init function, is called at address 0). An untraced %fs read counts as a cage read
// when every TLS offset constant the function loads is a cage offset.
//   other-tls / other-check   the same patterns for other thread-local variables (expected in both builds)
//   rest           everything else
// Ticks are attributed two ways: "exact" (the sampled pc) and "shifted" (the tick is given to the instruction that
// executes before the sampled pc, split evenly among control-flow predecessors), because a timer-signal sample
// records the next instruction to run and the cost of a slow instruction tends to show on the one after it (skid).
import { readFileSync, writeFileSync, appendFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const [mode, label, binary, nmFile, cageArg, outPrefix, ...logs] = process.argv.slice(2);
if (mode !== 'cyc' && mode !== 'lbr') { console.error('mode must be cyc or lbr'); process.exit(2); }
const CAGE = new Set(cageArg === 'none' ? [] : cageArg.split(','));
const COVER = 0.95, MAXF = 120;

// ---- nm symbols
const syms = [];
for (const l of readFileSync(nmFile, 'utf8').split('\n')) {
  const m = /^([0-9a-f]+) ([0-9a-f]+) ([tTwW]) (.*)$/.exec(l);
  if (m) syms.push({ a: parseInt(m[1], 16), s: parseInt(m[2], 16), n: m[4] });
}
syms.sort((x, y) => x.a - y.a);
const findSym = (pc) => {
  let lo = 0, hi = syms.length - 1, best = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (syms[mid].a <= pc) { best = mid; lo = mid + 1; } else hi = mid - 1; }
  if (best < 0) return null;
  const s = syms[best]; return pc < s.a + s.s ? s : null;
};

// ---- samples (T-188: perf script exports in place of T-152's --prof log reader; GC ticks are not known here, 0)
let total = 0, gcTicks = 0, inNode = 0, builtin = 0, unresolved = 0;
const pcHist = new Map(); const fnTicks = new Map();
// lbr mode: fnTicks holds block cycles per function; blocks keyed "to-from" -> { to, from, s, n (runs), c (cycles) }
const blocks = new Map();
const lbr = { samples: 0, entries: 0, blocks: 0, cycAll: 0, cycCxx: 0, cycBuiltin: 0, cycOther: 0, cycCross: 0 };
const lbrSamples = []; // [[block or null, cycles]..., window cycles] per sample
for (const log of logs) {
  for (const line of readFileSync(log, 'utf8').split('\n')) {
    if (mode === 'cyc') {
      const m = /^\s*([0-9a-f]+)\s+\((.*)\)\s*$/.exec(line); if (!m) continue;
      const pc = parseInt(m[1], 16); total++;
      if (!/\/bin\/node$/.test(m[2])) continue;
      inNode++;
      const s = findSym(pc);
      if (!s) { unresolved++; continue; }
      if (s.n.startsWith('Builtins_')) { builtin++; continue; }
      pcHist.set(pc, (pcHist.get(pc) ?? 0) + 1);
      fnTicks.set(s, (fnTicks.get(s) ?? 0) + 1);
    } else {
      const es = [...line.matchAll(/0x([0-9a-f]+)\/0x([0-9a-f]+)\/([PM-])\/[^/ ]*\/[^/ ]*\/(\d+)\//g)].map((m) => ({ from: parseInt(m[1], 16), to: parseInt(m[2], 16), cyc: Number(m[4]) }));
      if (es.length < 2) continue;
      lbr.samples++; lbr.entries += es.length; total++;
      const smp = []; let W = 0;
      for (let k = 0; k + 1 < es.length; k++) {
        const to = es[k + 1].to, from = es[k].from, c = es[k].cyc;
        lbr.blocks++; lbr.cycAll += c; W += c;
        const s = findSym(to), s2 = findSym(from);
        if (!s || !s2) { lbr.cycOther += c; smp.push([null, c]); continue; }            // JIT code, shared libraries, outside every nm symbol
        if (s !== s2 || from < to) { lbr.cycCross += c; smp.push([null, c]); continue; } // not one straight-line block of one function
        if (s.n.startsWith('Builtins_')) { lbr.cycBuiltin += c; smp.push([null, c]); continue; }
        lbr.cycCxx += c;
        const key = `${to}-${from}`; let b = blocks.get(key); if (!b) { b = { to, from, s, n: 0, c: 0 }; blocks.set(key, b); } b.n++; b.c += c;
        smp.push([b, c]);
      }
      // each sample counts once: its blocks' cycles as fractions of its window (the cycles of all its complete
      // blocks), so a window of slow blocks (a division loop) weighs no more than a window of fast ones; fnTicks
      // holds these fractions summed over samples (sample equivalents), and selects the functions
      if (W > 0) { for (const [b, c] of smp) if (b) fnTicks.set(b.s, (fnTicks.get(b.s) ?? 0) + c / W); lbrSamples.push([smp, W]); }
    }
  }
}
const fnBlocks = new Map(); for (const b of blocks.values()) { if (!fnBlocks.has(b.s)) fnBlocks.set(b.s, []); fnBlocks.get(b.s).push(b); }
const cxx = [...fnTicks.values()].reduce((a, b) => a + b, 0);
const ranked = [...fnTicks].sort((a, b) => b[1] - a[1]);
const selected = []; let covered = 0;
for (const [s, t] of ranked) { if (covered >= COVER * cxx || selected.length >= MAXF) break; selected.push(s); covered += t; }

// ---- disassembly and classification
const REG = {};
for (const [r, names] of Object.entries({
  rax: 'eax ax al ah', rbx: 'ebx bx bl bh', rcx: 'ecx cx cl ch', rdx: 'edx dx dl dh', rsi: 'esi si sil', rdi: 'edi di dil',
  rbp: 'ebp bp bpl', rsp: 'esp sp spl',
})) { REG[r] = r; for (const n of names.split(' ')) REG[n] = r; }
for (let i = 8; i <= 15; i++) for (const suf of ['', 'd', 'w', 'b']) REG[`r${i}${suf}`] = `r${i}`;
const reg = (op) => { const m = /^%([a-z0-9]+)$/.exec(op ?? ''); return m ? REG[m[1]] ?? null : null; };
const memRegs = (op) => { const m = /\((%\w+)?(?:,(%\w+))?(?:,\d)?\)/.exec(op ?? ''); return m ? [m[1], m[2]].filter(Boolean).map((x) => reg(x)).filter(Boolean) : []; };
const CALLER_SAVED = ['rax', 'rcx', 'rdx', 'rsi', 'rdi', 'r8', 'r9', 'r10', 'r11'];
const PREFIX = new Set(['data16', 'cs', 'ds', 'lock', 'rep', 'repz', 'repe', 'repnz', 'repne', 'notrack', 'bnd']);
const NOWRITE = /^(cmp|test|bt|push|nop|jmp|j[a-z]+|call|ret|prefetch|ucomis|comis|vucomis|vcomis|endbr|ud2|hlt|lfence|mfence|sfence|pause)/;

function disassemble(s) {
  const out = execFileSync('objdump', ['-d', '--no-show-raw-insn', `--start-address=${s.a}`, `--stop-address=${s.a + s.s}`, binary], { maxBuffer: 1 << 28 }).toString();
  const ins = [];
  for (const l of out.split('\n')) {
    const m = /^\s*([0-9a-f]+):\t(.*)$/.exec(l); if (!m) continue;
    let text = m[2].replace(/\s+<[^>]*>\s*$/, '').replace(/\s+#.*$/, '').trim();
    let words = text.split(/\s+/); while (words.length > 1 && PREFIX.has(words[0])) words.shift();
    const mn = words[0]; const rest = text.slice(text.indexOf(mn) + mn.length).trim();
    const ops = []; let depth = 0, cur = '';
    for (const ch of rest) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && depth === 0) { ops.push(cur.trim()); cur = ''; } else cur += ch; }
    if (cur.trim()) ops.push(cur.trim());
    ins.push({ a: parseInt(m[1], 16), mn, ops, text: m[2].replace(/\s+<[^>]*>\s*$/, '').trim() });
  }
  return ins;
}

function classify(s) {
  const ins = disassemble(s); const at = new Map(ins.map((x, i) => [x.a, i]));
  const isJcc = (x) => /^j(?!mp)[a-z]+$/.test(x.mn);
  const isJmp = (x) => /^jmpq?$/.test(x.mn);
  const isEnd = (x) => isJmp(x) || /^(retq?|ud2|hlt)$/.test(x.mn);
  const isPad = (x) => /^nop/.test(x.mn) || (x.mn === 'xchg' && x.ops[0] === '%ax' && x.ops[1] === '%ax');
  const target = (x) => { const t = /^[0-9a-f]+$/.test(x.ops[0] ?? '') ? parseInt(x.ops[0], 16) : null; return t !== null && at.has(t) ? at.get(t) : null; };
  const isCall0 = (x) => /^callq?$/.test(x.mn) && x.ops[0] === '0';
  const isMov = (x) => /^mov[lq]?$/.test(x.mn);
  const slotOf = (op) => { const m = /^(-?0x[0-9a-f]+)\(%rbp\)$/.exec(op ?? ''); return m ? m[1] : null; };
  const fsOp = (x) => x.ops.find((o) => o.includes('%fs:'));
  const near = (from, n, pred) => { for (let k = from; k >= 0 && k < Math.min(ins.length, from + n); k++) if (pred(k)) return true; return false; };
  const succ = ins.map((x, i) => {
    if (isJmp(x)) { const t = target(x); return t === null ? [] : [t]; }
    if (/^(retq?|ud2|hlt)$/.test(x.mn)) return [];
    if (isJcc(x)) { const t = target(x); return t === null ? [i + 1] : [i + 1, t]; }
    return i + 1 < ins.length ? [i + 1] : [];
  });
  const preds = ins.map(() => []); succ.forEach((ss, i) => ss.forEach((t) => { if (t < ins.length) preds[t].push(i); }));
  // must-analysis over the control flow: register -> 'base' (holds a cage base), 'off' (holds a cage TLS offset),
  // 'zero' (holds the weak init-function address 0); stack slots that only ever receive 'off' or 'zero' (spills)
  const slotKind = new Map(); const badSlots = new Set();
  // fallback when the offset register cannot be traced: if every TLS offset constant this function loads is a cage
  // offset, an untraced %fs read is a cage read too (never true for E9c, whose cage set is empty)
  const fnOffsets = new Set(ins.filter((x) => isMov(x) && /^\$0xffffffffffffff[0-9a-f]{2}$/.test(x.ops[0] ?? '')).map((x) => x.ops[0].slice(1)));
  const onlyCage = CAGE.size > 0 && fnOffsets.size > 0 && [...fnOffsets].every((v) => CAGE.has(v));
  const isCageFs = (op, st) => {
    const imm = /%fs:(0x[0-9a-f]+)$/.exec(op)?.[1]; if (imm) return CAGE.has(imm);
    const r = memRegs(op.replace('%fs:', ''))[0]; if (!r) return false;
    return st.get(r) === 'off' || (onlyCage && !['zero', 'base'].includes(st.get(r)));
  };
  const transfer = (x, st) => {
    const o = new Map(st); const dst = reg(x.ops.at(-1));
    if (/^callq?$/.test(x.mn) && !isCall0(x)) for (const r of CALLER_SAVED) o.delete(r);
    if (isMov(x) && dst) {
      const src = x.ops[0]; o.delete(dst);
      if (src.startsWith('$')) { const v = src.slice(1); if (CAGE.has(v)) o.set(dst, 'off'); else if (v === '0x0') o.set(dst, 'zero'); return o; }
      if (src.includes('%fs:')) { if (isCageFs(src, st)) o.set(dst, 'base'); return o; }
      const sl = slotOf(src); if (sl) { if (slotKind.has(sl) && !badSlots.has(sl)) o.set(dst, slotKind.get(sl)); return o; }
      const sr = reg(src); if (sr && st.has(sr) && /^%r/.test(src) && /^%r/.test(x.ops[1])) o.set(dst, st.get(sr));
      return o;
    }
    if (dst && !NOWRITE.test(x.mn)) o.delete(dst);
    if (/^(cltq|cdqe|cwtl)$/.test(x.mn)) o.delete('rax');
    if (/^(cqto|cltd)$/.test(x.mn)) o.delete('rdx');
    return o;
  };
  let IN;
  for (let round = 0; round < 3; round++) {
    IN = ins.map(() => null); IN[0] = new Map();
    for (let iter = 0, changed = true; changed && iter < 60; iter++) {
      changed = false;
      for (let i = 0; i < ins.length; i++) {
        if (IN[i] === null) continue;
        const out = transfer(ins[i], IN[i]);
        for (const t of succ[i]) {
          if (t >= ins.length) continue;
          const old = IN[t];
          const nw = old === null ? new Map(out) : new Map([...old].filter(([r, k]) => out.get(r) === k));
          if (old === null || nw.size !== old.size) { IN[t] = nw; changed = true; }
        }
      }
    }
    // stack slots written by this function: a slot is a constant spill slot only if every write stores the same kind
    slotKind.clear(); badSlots.clear();
    ins.forEach((x, i) => {
      const sl = slotOf(x.ops.at(-1)); if (!sl || NOWRITE.test(x.mn)) return;
      const k = isMov(x) && reg(x.ops[0]) && IN[i] ? IN[i].get(reg(x.ops[0])) : undefined;
      if (k === 'off' || k === 'zero') { if (slotKind.has(sl) && slotKind.get(sl) !== k) badSlots.add(sl); slotKind.set(sl, k); } else badSlots.add(sl);
    });
  }
  const ST = (i) => IN[i] ?? new Map();
  const cls = ins.map(() => 'rest');
  ins.forEach((x, i) => {
    const st = ST(i); const op = fsOp(x);
    if (op) { cls[i] = isCageFs(op, st) ? 'cage-tls' : 'other-tls'; return; }
    if (isMov(x) && CAGE.has((x.ops[0] ?? '').slice(1)) && reg(x.ops[1])) { cls[i] = 'cage-setup'; return; }
    if (isMov(x) && slotOf(x.ops[1]) && ['off', 'zero'].includes(st.get(reg(x.ops[0])))) { cls[i] = 'spill'; return; }
    if (isMov(x) && slotOf(x.ops[0]) && slotKind.has(slotOf(x.ops[0])) && !badSlots.has(slotOf(x.ops[0])) && reg(x.ops[1])) { cls[i] = 'spill'; return; }
    if (/^add[lq]?$/.test(x.mn) && x.ops.length === 2 && reg(x.ops[0]) && reg(x.ops[1]) && (st.get(reg(x.ops[0])) === 'base' || st.get(reg(x.ops[1])) === 'base')) { cls[i] = 'cage-add'; return; }
    if (/^lea[lq]?$/.test(x.mn) && memRegs(x.ops[0]).some((r) => st.get(r) === 'base')) { cls[i] = 'cage-add'; return; }
    // a call to an out-of-line pointer-compression helper (E9n: TaggedField<MapWord, 0,
    // V8HeapCompressionSchemeImpl<MainCage>>::Relaxed_Load_Map_Word, which E9c inlines as one load)
    if (CAGE.size && /^callq?$/.test(x.mn) && /^[0-9a-f]+$/.test(x.ops[0] ?? '') && x.ops[0] !== '0' && /CompressionScheme|PtrComprCageBase|MainCage/.test(findSym(parseInt(x.ops[0], 16))?.n ?? '')) { cls[i] = 'cage-call'; return; }
  });
  // init checks: test %Z,%Z (Z holds the weak address 0) or cmpq $0x0,<zero slot>, then a conditional jump
  const checks = [];
  ins.forEach((x, i) => {
    const st = ST(i);
    const isTest = /^test[lq]?$/.test(x.mn) && reg(x.ops[0]) && reg(x.ops[0]) === reg(x.ops[1]) && st.get(reg(x.ops[0])) === 'zero';
    const isCmp = /^cmp[lq]?$/.test(x.mn) && x.ops[0] === '$0x0' && slotKind.get(slotOf(x.ops[1])) === 'zero' && !badSlots.has(slotOf(x.ops[1]));
    // fallback: test %R,%R then a je whose fall-through calls address 0 within 5 instructions (only an undefined
    // weak symbol, the thread_local init function, gives call 0)
    const isTestCall0 = /^test[lq]?$/.test(x.mn) && reg(x.ops[0]) && reg(x.ops[0]) === reg(x.ops[1]) && i + 1 < ins.length && ins[i + 1].mn === 'je' && near(i + 2, 5, (q) => isCall0(ins[q]));
    if ((isTest || isCmp || isTestCall0) && i + 1 < ins.length && isJcc(ins[i + 1])) checks.push(i);
  });
  // a cage use: a cage TLS read, a base add, or a memory operand addressed from a register holding the cage base
  const cageUse = (k) => cls[k] === 'cage-tls' || cls[k] === 'cage-add' || ins[k].ops.some((o) => o.includes('(') && !o.includes('%fs:') && memRegs(o).some((r) => ST(k).get(r) === 'base'));
  // stubs: a block after an unconditional jump (or padding after one) that only reloads, reads or adds the cage base
  // and jumps back
  const stubBack = new Map();
  for (let t = 1; t < ins.length; t++) {
    let p = t - 1; while (p > 0 && isPad(ins[p])) p--;
    if (!isEnd(ins[p]) || !preds[t].some((q) => isJcc(ins[q]))) continue;
    for (let q = t; q < Math.min(ins.length, t + 4); q++) {
      if (isJmp(ins[q])) { if (q > t && near(t, q - t, cageUse) ) { cls[q] = 'cage-stub'; stubBack.set(t, target(ins[q])); } break; }
      if (!['cage-tls', 'cage-add', 'spill', 'other-tls'].includes(cls[q])) break;
    }
  }
  // T-188 fix (2026-12-04): the rule above misses stubs that follow a call (a noreturn call, not a jump), that are
  // the fall-through of a `jne` check, or that start with the offset setup. Added rule: a block reached from an init
  // check's conditional jump, taken side or fall-through, made only of cage-base instructions (offset setup, spill
  // or reload, TLS read, add) with a cage use, ending in a jmp, is a stub. A fall-through that holds `call 0` (the
  // never-taken init call) stops at the call and is no stub.
  for (const i of checks) {
    const j = i + 1;
    for (const t of [target(ins[j]), j + 1]) {
      if (t === null || t >= ins.length || stubBack.has(t)) continue;
      for (let q = t; q < Math.min(ins.length, t + 6); q++) {
        if (isJmp(ins[q])) { if (q > t && near(t, q - t, cageUse)) { cls[q] = 'cage-stub'; stubBack.set(t, target(ins[q])); } break; }
        if (!['cage-tls', 'cage-add', 'cage-setup', 'spill'].includes(cls[q])) break;
      }
    }
  }
  const zeroRegsUsed = new Set();
  // the zero register (or slot) holds the address of one thread_local's init function; when any of its checks
  // guards a cage-base read, all its checks belong to the cage base (GCC keeps a check whose read was merged away)
  const keyOf = (i) => reg(ins[i].ops[1]) ?? slotOf(ins[i].ops[1]);
  const guards = (i) => { const j = i + 1; const t = target(ins[j]); return near(j + 1, 10, cageUse) || (t !== null && (near(t, 4, cageUse) || stubBack.has(t))); };
  const cageKeys = new Set(checks.filter(guards).map(keyOf));
  for (const i of checks) {
    const j = i + 1; const t = target(ins[j]);
    const cage = cageKeys.has(keyOf(i));
    const k = cage ? 'cage' : 'other';
    cls[i] = `${k}-check`; cls[j] = `${k}-check`;
    if (cage && reg(ins[i].ops[1])) zeroRegsUsed.add(reg(ins[i].ops[1]));
    if (!cage || t === null || ins[j].mn !== 'je') continue;
    // je skips the init call: the fall-through up to the stub's return point (or up to the je target) never runs
    // (the straight-line fall-through up to the first join point, where another jump lands: the stub's return
    // point or the je target; it must contain the call 0)
    let end = j + 1; let c0 = -1;
    while (end < ins.length && end - j < 20 && (end === j + 1 || preds[end].every((q) => q === end - 1))) { if (isCall0(ins[end])) c0 = end; end++; }
    if (c0 < 0) continue;
    for (let r = j + 1; r < end; r++) cls[r] = 'cage-callpath';
  }
  const anyCage = checks.some((i) => cls[i] === 'cage-check') || cls.includes('cage-tls');
  ins.forEach((x, i) => {
    if (isMov(x) && x.ops[0] === '$0x0' && zeroRegsUsed.has(reg(x.ops[1])) && cls[i] === 'rest') cls[i] = 'cage-setup';
    if (cls[i] === 'spill') cls[i] = anyCage ? 'cage-spill' : 'other-check';
  });
  return { ins, cls, preds };
}


const CLASSES = ['cage-tls', 'cage-check', 'cage-stub', 'cage-add', 'cage-setup', 'cage-spill', 'cage-call', 'cage-callpath', 'other-tls', 'other-check', 'other-stub', 'rest'];
const zero = () => Object.fromEntries(CLASSES.map((c) => [c, 0]));
const result = { label, mode, binary, logs, ticks: { total, gc: gcTicks, inNodeBinary: inNode, builtinsInBinary: builtin, unresolved, cxx, selectedCovered: covered, selectedFunctions: selected.length }, exact: zero(), shifted: zero(), staticCount: zero(), functions: [] };
// T-188, lbr mode: per class executed instructions and cycles (cage-only blocks, any-cage blocks, split by count)
const isCageCls = (c) => c.startsWith('cage-');
if (mode === 'lbr') result.lbr = { ...lbr, selectedCycles: covered, unmapped: 0, invalid: 0, invalidRuns: 0, instr: zero(), cyc: zero(), cagePure: 0, cagePureRuns: 0, cageAny: 0, callpathRuns: 0 };
const excerpts = [];
if (process.env.DUMP) rmSync(`${outPrefix}.dump.txt`, { force: true });
for (const s of selected) {
  const { ins, cls, preds } = classify(s);
  const f = { name: s.n, addr: s.a.toString(16), size: s.s, instructions: ins.length, ticks: fnTicks.get(s), exact: zero(), shifted: zero(), staticCount: zero() };
  let tk = ins.map((x) => pcHist.get(x.a) ?? 0);
  if (mode === 'lbr') {
    // each block that ran inside this function: its instructions by class, its cycles three ways
    const at = new Map(ins.map((x, i) => [x.a, i])); const ex = ins.map(() => 0);
    const L = f.lbr = { cycles: 0, runs: 0, unmapped: 0, invalid: 0, invalidRuns: 0, instr: zero(), cyc: zero(), cagePure: 0, cagePureRuns: 0, cageAny: 0, callpathRuns: 0 };
    for (const b of fnBlocks.get(s) ?? []) {
      const i0 = at.get(b.to), i1 = at.get(b.from);
      L.cycles += b.c; L.runs += b.n; b.fn = f; b.info = { bad: true };
      if (i0 === undefined || i1 === undefined || i1 < i0) { L.unmapped += b.c; continue; }
      // a block that cannot have run as one straight line: it ends on an instruction that is not a branch, or holds a
      // jmp, call or ret before its end (that branch would have its own LBR entry). Seen in this VM when an entry is
      // missing from the stack (for example a block running through `call 0` of a never-taken init path); left out.
      const isBr = (x) => /^(j[a-z]+|callq?|retq?)$/.test(x.mn);
      let bad = !isBr(ins[i1]); for (let i = i0; i < i1 && !bad; i++) if (/^(jmpq?|callq?|retq?)$/.test(ins[i].mn)) bad = true;
      if (bad) { L.invalid += b.c; L.invalidRuns += b.n; continue; }
      const cnt = zero(); for (let i = i0; i <= i1; i++) { cnt[cls[i]]++; ex[i] += b.n; }
      const n = i1 - i0 + 1, nc = CLASSES.filter(isCageCls).reduce((a, c) => a + cnt[c], 0);
      b.info = { cnt, n, nc, last: cls[i1] }; // last: the class of the taken branch that ends the block
      for (const c of CLASSES) { L.instr[c] += b.n * cnt[c]; L.cyc[c] += b.c * cnt[c] / n; }
      if (nc === n) { L.cagePure += b.c; L.cagePureRuns += b.n; }
      if (nc > 0) L.cageAny += b.c;
      if (cnt['cage-callpath']) L.callpathRuns += b.n;
    }
    for (const k of ['unmapped', 'invalid', 'invalidRuns', 'cagePure', 'cagePureRuns', 'cageAny', 'callpathRuns']) result.lbr[k] += L[k];
    for (const c of CLASSES) { result.lbr.instr[c] += L.instr[c]; result.lbr.cyc[c] += L.cyc[c]; }
    tk = ex; // dump and excerpts show how often each instruction ran in the sampled blocks
  }
  ins.forEach((x, i) => {
    f.staticCount[cls[i]]++; f.exact[cls[i]] += tk[i];
    // predecessors that can run: the never-taken init call path is left out unless it is the only way in
    const live = preds[i].filter((q) => cls[q] !== 'cage-callpath');
    const p = live.length ? live : preds[i].length ? preds[i] : i > 0 ? [i - 1] : [i];
    for (const q of p) f.shifted[cls[q]] += tk[i] / p.length;
  });
  for (const c of CLASSES) { result.exact[c] += f.exact[c]; result.shifted[c] += f.shifted[c]; result.staticCount[c] += f.staticCount[c]; }
  result.functions.push(f);
  if (process.env.DUMP) // full classified listing of every selected function, for checking the classes
    appendFileSync(`${outPrefix}.dump.txt`, `== ${s.n}\n` + ins.map((x, i) => `${String(tk[i]).padStart(6)}  ${cls[i].padEnd(13)} ${x.a.toString(16)}: ${x.text.slice(0, 100)}`).join('\n') + '\n');
  // excerpt: the 24-instruction window with the most ticks
  let best = 0, bestSum = -1; for (let i = 0; i < ins.length; i++) { let sum = 0; for (let k = i; k < Math.min(ins.length, i + 24); k++) sum += tk[k]; if (sum > bestSum) { bestSum = sum; best = i; } }
  const lines = mode === 'lbr' ? [`== ${label} | ${s.n.slice(0, 150)} | ${f.ticks} block cycles, ${ins.length} instructions | window ${bestSum} instruction runs (column 1: runs of each instruction in the sampled blocks)`]
    : [`== ${label} | ${s.n.slice(0, 150)} | ${f.ticks} samples, ${ins.length} instructions | window ${bestSum} samples`];
  for (let k = best; k < Math.min(ins.length, best + 24); k++) lines.push(`${String(tk[k]).padStart(6)}  ${cls[k].padEnd(13)} ${ins[k].a.toString(16)}: ${ins[k].text.slice(0, 90)}`);
  excerpts.push(lines.join('\n'));
}
const pct = (v) => (100 * v / cxx).toFixed(1) + '%';
const sumCage = (o) => CLASSES.filter((c) => c.startsWith('cage-')).reduce((a, c) => a + o[c], 0);
for (const f of result.functions) { f.cageExact = sumCage(f.exact); f.cageShifted = Math.round(sumCage(f.shifted)); }
result.cageExact = sumCage(result.exact); result.cageShifted = Math.round(sumCage(result.shifted));
for (const c of CLASSES) result.shifted[c] = Math.round(result.shifted[c]);
for (const f of result.functions) for (const c of CLASSES) f.shifted[c] = Math.round(f.shifted[c]);
if (mode === 'lbr') {
  const R = result.lbr; const sumC = (o) => CLASSES.filter(isCageCls).reduce((a, c) => a + o[c], 0);
  R.cageSplit = sumC(R.cyc); R.instrAll = CLASSES.reduce((a, c) => a + R.instr[c], 0); R.instrCage = sumC(R.instr);
  for (const f of result.functions) { f.lbr.cageSplit = sumC(f.lbr.cyc); f.lbr.instrAll = CLASSES.reduce((a, c) => a + f.lbr.instr[c], 0); f.lbr.instrCage = sumC(f.lbr.instr); }
  // weighted by sample (main result): every sample counts once, each of its blocks as a fraction of its window; the
  // means over samples estimate shares of time (t*) and instructions per cycle (ipc*) without the bias of summing
  // cycles, which gives a window of slow blocks more weight. The raw sums above stay in the JSON for comparison.
  // br: taken branches per cycle (every block ends in one: its LBR entry); brCls: of them, those whose branch
  // instruction is in a selected function, by its class (the cage check's je, the stub's jmp back)
  const T = R.w = { tOther: 0, tCxx: 0, tUnsel: 0, tSel: 0, tInvalid: 0, tCls: zero(), tPure: 0, tAny: 0, ipc: zero(), br: 0, brCls: zero() };
  for (const f of result.functions) f.lbr.w = { time: 0, tInvalid: 0, tCls: zero(), tPure: 0, tAny: 0, ipc: zero() };
  for (const [smp, W] of lbrSamples) for (const [b, c] of smp) {
    const w = c / W; T.br += 1 / W; if (b?.info?.last) T.brCls[b.info.last] += 1 / W;
    if (!b) { T.tOther += w; continue; }
    T.tCxx += w;
    if (!b.fn) { T.tUnsel += w; continue; }
    const F = b.fn.lbr.w; T.tSel += w; F.time += w;
    if (b.info.bad) { T.tInvalid += w; F.tInvalid += w; continue; }
    const { cnt, n, nc } = b.info;
    for (const k of CLASSES) if (cnt[k]) { T.tCls[k] += w * cnt[k] / n; F.tCls[k] += w * cnt[k] / n; T.ipc[k] += cnt[k] / W; F.ipc[k] += cnt[k] / W; }
    if (nc === n) { T.tPure += w; F.tPure += w; }
    if (nc > 0) { T.tAny += w; F.tAny += w; }
  }
  const S = R.samples; const div = (o) => { for (const k of Object.keys(o)) if (typeof o[k] === 'number') o[k] /= S; else div(o[k]); };
  div(T); for (const f of result.functions) div(f.lbr.w);
  T.tCage = sumC(T.tCls); T.ipcCage = sumC(T.ipc); T.brCage = sumC(T.brCls); T.ipcAll = CLASSES.reduce((a, c) => a + T.ipc[c], 0);
  for (const f of result.functions) { const F = f.lbr.w; F.tCage = sumC(F.tCls); F.ipcCage = sumC(F.ipc); F.ipcAll = CLASSES.reduce((a, c) => a + F.ipc[c], 0); }
  writeFileSync(`${outPrefix}.json`, JSON.stringify(result, null, 1));
  writeFileSync(`${outPrefix}.excerpts.txt`, excerpts.join('\n\n') + '\n');
  const q = (v, d) => `${(100 * v / d).toFixed(1)}%`;
  console.log(`${label} (lbr): samples ${R.samples}, entries ${R.entries}, blocks ${R.blocks}; block cycles ${R.cycAll}: C++ ${R.cycCxx} (${q(R.cycCxx, R.cycAll)}), builtins ${R.cycBuiltin}, other (JIT, libraries) ${R.cycOther}, across functions ${R.cycCross}; ${selected.length} functions selected; raw cycles unmapped ${R.unmapped}, not one straight line ${R.invalid} (${R.invalidRuns} block runs)`);
  console.log(`  weighted by sample, share of time: C++ ${q(T.tCxx, 1)}, selected functions ${q(T.tSel, 1)} (${q(T.tSel, T.tCxx)} of C++), other C++ ${q(T.tUnsel, 1)}, not C++ ${q(T.tOther, 1)}; left out as not one straight line ${q(T.tInvalid, 1)}`);
  console.log(`  weighted, cage-base sequences: split by count ${q(T.tCage, 1)} of time, cage-only blocks ${q(T.tPure, 1)}, any-cage blocks ${q(T.tAny, 1)}; by class (split): ` + CLASSES.filter(isCageCls).map((c) => `${c} ${q(T.tCls[c], 1)}`).join(', '));
  console.log(`  weighted, instructions per cycle in the selected functions' blocks: ${T.ipcAll.toFixed(3)} (${(T.ipcAll / T.tSel).toFixed(2)} per cycle spent there), of them cage-base ${T.ipcCage.toFixed(3)} (${q(T.ipcCage, T.ipcAll)}); by class: ` + CLASSES.filter(isCageCls).map((c) => `${c} ${T.ipc[c].toFixed(4)}`).join(', '));
  console.log(`  weighted, taken branches per cycle: ${T.br.toFixed(4)}, ending in a cage-base instruction ${T.brCage.toFixed(4)} (${q(T.brCage, T.br)}); by class: ` + CLASSES.filter(isCageCls).map((c) => `${c} ${T.brCls[c].toFixed(4)}`).join(', '));
  console.log(`  raw sums (not weighted): executed instructions ${R.instrAll}, cage-base ${R.instrCage} (${q(R.instrCage, R.instrAll)}); cycles: cage-only blocks ${R.cagePure} (${R.cagePureRuns} runs, ${(R.cagePure / Math.max(1, R.cagePureRuns)).toFixed(2)} cycles each), split ${Math.round(R.cageSplit)} (${q(R.cageSplit, R.cycAll)} of all block cycles), any ${R.cageAny} (${q(R.cageAny, R.cycAll)}); runs of blocks holding call-path instructions ${R.callpathRuns}`);
  for (const f of result.functions.slice(0, 15)) { const F = f.lbr.w; console.log(`  ${q(F.time, 1).padStart(6)} of time, cage split/only/any ${q(F.tCage, F.time)}/${q(F.tPure, F.time)}/${q(F.tAny, F.time)} of it  ${f.name.slice(0, 100)}`); }
  process.exit(0);
}
writeFileSync(`${outPrefix}.json`, JSON.stringify(result, null, 1));
writeFileSync(`${outPrefix}.excerpts.txt`, excerpts.join('\n\n') + '\n');
console.log(`${label}: ticks ${total} (GC ${gcTicks}), node binary ${inNode}, builtins ${builtin}, C++ ${cxx}; ${selected.length} functions cover ${covered} (${pct(covered)}) of C++`);
console.log(`  cage sequences: exact ${result.cageExact} (${pct(result.cageExact)} of C++), shifted ${result.cageShifted} (${pct(result.cageShifted)})`);
console.log('  exact by class:   ' + CLASSES.map((c) => `${c} ${result.exact[c]}`).join(', '));
console.log('  shifted by class: ' + CLASSES.map((c) => `${c} ${result.shifted[c]}`).join(', '));
console.log('  static instructions by class: ' + CLASSES.map((c) => `${c} ${result.staticCount[c]}`).join(', '));
for (const f of result.functions.slice(0, 15)) console.log(`  ${String(f.ticks).padStart(6)} cage ${String(f.cageExact).padStart(5)}/${String(f.cageShifted).padStart(5)}  ${f.name.slice(0, 110)}`);
