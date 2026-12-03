// ab.mjs: for each run of run-t151.mjs, compares
//   A/B   alp24 (the T-151 scripts) with alp24 before (the scripts as printed before T-151), same container image;
//   W     win24 with the 2026-12-02 Windows run of the hand-made Windows copy on the same Node.js 24.22.1
//         (D:\Company\labs-windows\js\out\<doc>\<id>__24.22.1[__norm]__r1.txt; "norm" = with the output preload).
// Lines are masked as compare.mjs does (addresses in both forms, script paths, "took … ms", the arch word).
// Usage: node ab.mjs <lab root> [old lab root]
import fs from 'node:fs';
import path from 'node:path';
const lab = process.argv[2], old = process.argv[3] ?? 'D:/Company/labs-windows/js';
const norm = (l) => l
  .replace(/file:\/\/\/[A-Za-z]:\/[^\s:)\]]*\/(scripts(-win|-b14|-before)?\/\w+\/)/g, '')
  .replace(/\/work\//g, '')
  .replace(/0x[0-9a-fA-F]{4,}/g, '0x…').replace(/\b[0-9A-F]{12,16}\b/g, '0x…')
  .replace(/took [\d.]+ ms/g, 'took … ms')
  .replace(/\b(arm64|x64)\b/g, 'ARCH')
  .replace(/\s+$/, '');
const body = (f) => {
  if (!fs.existsSync(f)) return null;
  const t = fs.readFileSync(f, 'utf8').split(/\r?\n/);
  const s = t.indexOf('# ---- output') + 1, e = t.indexOf('# ---- stderr');
  return t.slice(s, e >= 0 ? e : undefined).filter((l) => l !== '' && !l.startsWith('# with the address')).map(norm);
};
const diff = (a, b) => {
  if (!a || !b) return 'missing';
  if (a.join('\n') === b.join('\n')) return 'same';
  const onlyA = a.filter((l) => !b.includes(l)), onlyB = b.filter((l) => !a.includes(l));
  if (!onlyA.length && !onlyB.length) return 'same lines, other order';
  return `differs\n${onlyA.slice(0, 8).map((l) => `      new: ${l}`).join('\n')}\n${onlyB.slice(0, 8).map((l) => `      old: ${l}`).join('\n')}`;
};
for (const doc of fs.readdirSync(path.join(lab, 'out'))) {
  for (const f of fs.readdirSync(path.join(lab, 'out', doc)).filter((x) => x.endsWith('__alp24__r1.txt')).sort()) {
    const id = f.replace('__alp24__r1.txt', '');
    const ab = diff(body(path.join(lab, 'out', doc, f)), body(path.join(lab, 'out', doc, `${id}__alp24__before__r1.txt`)));
    const oldFile = [`${id}__24.22.1__norm__r1.txt`, `${id}__24.22.1__r1.txt`].map((x) => path.join(old, 'out', doc, x)).find((x) => fs.existsSync(x));
    const w = oldFile ? diff(body(path.join(lab, 'out', doc, `${id}__win24__r1.txt`)), body(oldFile)) : 'no 2026-12-02 run';
    console.log(`${doc}/${id}\n  A/B alpine: ${ab}\n  W vs 2026-12-02 ${oldFile ? path.basename(oldFile) : ''}: ${w}`);
  }
}
