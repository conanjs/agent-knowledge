// compare.mjs: compares each Windows run in out/ with the baseline output the doc quotes for the same command, after
// masking what changes from run to run or machine to machine (addresses, paths, the arch word, "took … ms").
// Usage: node compare.mjs <worktree root> <lab root> [doc] [--build=<b>] [--variant=<v>] [--show]
// Prints one line per (entry, build, variant, run): same | differs (n lines) | no baseline; --show prints the diffs.
import fs from 'node:fs';
import path from 'node:path';
const [root, lab, docFilter] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const opt = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
const DOCS = {
  compiler: 'knowledge/js-runtime/v8-compiler-pipeline-deep-dive.md', object: 'knowledge/js-runtime/v8-object-and-value-representation-deep-dive.md',
  memory: 'knowledge/js-runtime/v8-memory-and-startup-deep-dive.md', engine: 'knowledge/performance/code-review/problem-classes-javascript-engine.md',
  language: 'knowledge/performance/code-review/problem-classes-javascript-language.md', nodejs: 'knowledge/performance/code-review/problem-classes-nodejs-runtime.md',
};
const runs = JSON.parse(fs.readFileSync(path.join(lab, 'runs.json'), 'utf8'));
const docLines = Object.fromEntries(Object.entries(DOCS).map(([k, f]) => [k, fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n').split('\n')]));

function textBlocksAfter(lines, from, limit = 120) {
  const out = [];
  for (let i = from; i < Math.min(lines.length, from + limit); i++) {
    if (/^<\/details>/.test(lines[i])) break;
    if (/^```text/.test(lines[i])) { let j = i + 1; while (j < lines.length && !lines[j].startsWith('```')) j++; out.push(lines.slice(i + 1, j)); i = j; }
  }
  return out;
}
function expectedFor(e) {
  const lines = docLines[e.doc];
  if (!e.line) return null;
  const blocks = textBlocksAfter(lines, e.line);
  if (!blocks.length) return null;
  if (e.doc === 'memory') {
    const want = ['node', ...e.flags, e.script, ...e.args].join(' ');
    for (const b of blocks) {
      const at = b.findIndex((l) => l.replace(/\s+\(also.*$/, '').trim() === `$ ${want}`);
      if (at >= 0) { let j = at + 1; while (j < b.length && !b[j].startsWith('$ ')) j++; return b.slice(at + 1, j); }
    }
    return null;
  }
  return blocks[0];
}
const norm = (l) => l
  .replace(/file:\/\/\/[A-Za-z]:\/[^\s:)\]]*\/(scripts(-win|-b14)?\/\w+\/)/g, '')
  .replace(/\/work\//g, '')
  .replace(/0x[0-9a-fA-F]{4,}/g, '0x…').replace(/\b[0-9A-F]{12,16}\b/g, '0x…')
  .replace(/took [\d.]+ ms/g, 'took … ms')
  .replace(/\b(arm64|x64)\b/g, 'ARCH')
  .replace(/\s+$/, '');

const outDirs = Object.keys(DOCS).filter((d) => !docFilter || d === docFilter);
const summary = {};
const records = [];
for (const doc of outDirs) {
  const dir = path.join(lab, 'out', doc);
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.txt') && !x.endsWith('.raw.txt')).sort()) {
    const [id, build, ...rest] = f.replace(/\.txt$/, '').split('__');
    const run = rest.pop(); const variant = rest[0] ?? '';
    if (opt.build && build !== opt.build) continue;
    if (opt.variant !== undefined && variant !== (opt.variant === true ? '' : opt.variant)) continue;
    const e = runs.find((r) => r.doc === doc && r.id === id);
    const text = fs.readFileSync(path.join(dir, f), 'utf8').split(/\r?\n/);
    const exit = text.find((l) => l.startsWith('# exit'))?.match(/exit (-?\d+)/)?.[1];
    const body = text.slice(text.indexOf('# ---- output') + 1, text.indexOf('# ---- stderr') >= 0 ? text.indexOf('# ---- stderr') : undefined).filter((l) => l !== '' && !l.startsWith('# with the address'));
    const stderr = text.indexOf('# ---- stderr') >= 0 ? text.slice(text.indexOf('# ---- stderr') + 1).filter(Boolean) : [];
    const exp = e ? expectedFor(e) : null;
    let verdict;
    if (!exp) verdict = 'no baseline';
    else {
      const a = exp.map(norm).filter(Boolean), b = body.map(norm).filter(Boolean);
      const onlyDoc = a.filter((l) => !b.includes(l)), onlyWin = b.filter((l) => !a.includes(l));
      verdict = !onlyDoc.length && !onlyWin.length ? (a.join('\n') === b.join('\n') ? 'same' : 'same lines, other order') : `differs (${onlyDoc.length} doc-only, ${onlyWin.length} win-only)`;
      if (opt.show && verdict.startsWith('differs')) verdict += '\n' + onlyDoc.slice(0, 12).map((l) => `    doc: ${l}`).join('\n') + '\n' + onlyWin.slice(0, 12).map((l) => `    win: ${l}`).join('\n');
    }
    if (exit !== '0') verdict += ` [exit ${exit}]`;
    if (stderr.length) verdict += ` [stderr: ${stderr[0].slice(0, 120)}]`;
    if (!opt.table) console.log(`${doc}/${id} ${build}${variant ? ' ' + variant : ''} ${run}: ${verdict}`);
    const k = verdict.split(/[\s(\n]/)[0]; summary[k] = (summary[k] ?? 0) + 1;
    records.push({ doc, id, build, variant, run, verdict: verdict.split('\n')[0], body: body.map(norm).filter(Boolean).join('\n'), exit });
  }
}
if (opt.table) {
  // One line per entry: the run that counts per column (norm before plain, b14norm before b14), all repeats folded;
  // "=24" / "≠24": the same column's output against the Windows 24.22.1 output (normalized).
  const pick = (rs, prefs) => { for (const p of prefs) { const x = rs.filter((r) => r.variant === p); if (x.length) return x; } return []; };
  const keys = [...new Set(records.map((r) => `${r.doc}/${r.id}`))];
  for (const k of keys) {
    const rs = records.filter((r) => `${r.doc}/${r.id}` === k);
    const col = (build, prefs) => pick(rs.filter((r) => r.build === build), prefs);
    const w24 = col('24.22.1', ['norm', '']);
    const cell = (x) => {
      if (!x.length) return '-';
      const vs = [...new Set(x.map((r) => r.verdict.replace(/ \[stderr.*$/, '')))];
      const bodies = new Set(x.map((r) => r.body));
      let s = vs.length === 1 ? vs[0] : `mixed: ${vs.join(' / ')}`;
      if (x.length > 1) s += ` (${x.length} runs, ${bodies.size} distinct)`;
      if (w24.length && x !== w24 && x[0].build !== '24.22.1') s += x[0].body === w24[0].body ? ' =24' : ' ≠24';
      return `${x[0].variant ? x[0].variant + ':' : ''}${s}`;
    };
    const aw = rs.filter((r) => r.variant === 'aswritten').map((r) => `${r.build}:${r.exit === '0' ? (r.verdict.startsWith('same') ? 'ok' : 'wrong') : 'exit ' + r.exit}`);
    console.log(`${k}\n   22: ${cell(col('22.23.4', ['norm', '']))}\n   24: ${cell(w24)}\n   25: ${cell(col('25.7.0', ['norm', '']))}${rs.some((r) => /b14/.test(r.variant)) ? `\n   25 b14: ${cell(col('25.7.0', ['b14norm', 'b14']))}` : ''}${aw.length ? `\n   as written: ${aw.join(', ')}` : ''}`);
  }
}
console.log(JSON.stringify(summary));
