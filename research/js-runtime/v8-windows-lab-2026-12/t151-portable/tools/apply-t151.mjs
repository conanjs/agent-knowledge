// apply-t151.mjs: tracker item T-151 (2026-12-03). Edits the lab scripts printed in the V8 / Node.js docs so that the
// printed text runs unchanged on macOS, Linux and Windows (Git Bash for the .sh scripts):
//   - a script that re-runs itself passes fileURLToPath(import.meta.url) to the child, not
//     new URL(import.meta.url).pathname ("/D:/..." on Windows);
//   - files the scripts write go to os.tmpdir() (%TEMP% on Windows), not /tmp/ ("\tmp\" on the current drive);
//     an import() of such a file takes a file: URL;
//   - a split of a child's output accepts CR-LF (V8's own lines end in CR-LF on Windows: text-mode stdout);
//   - an address pattern accepts both forms: 0x + lower-case hex (POSIX printf %p, and V8's own hex) or the 16
//     upper-case hex digits without 0x of the MSVC runtime (for example 0000022BA04D4F71);
//   - mega.sh runs from the folder of its scripts (no "cd /tmp", no "/work/") and the .sh address masks take both forms.
// Every JS change stays on its own line, so no line or column a trace prints moves (new imports join the existing
// import line). Each edit names the script line, the exact old text and how often it must occur.
// Usage: node apply-t151.mjs <worktree root> <manifest.json made by extract.mjs from the unchanged docs>
import fs from 'node:fs';
import path from 'node:path';

const [root, manifestFile] = process.argv.slice(2);
const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
const A = '(?:0x[0-9a-f]+|[0-9A-F]{16})';
const IMP2 = [2, "import { spawnSync } from 'node:child_process';", "import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';"];
const P = (n) => [n, 'new URL(import.meta.url).pathname', 'fileURLToPath(import.meta.url)'];
const SPLIT = (n, k = 1) => [n, "r.stdout.split('\\n')", 'r.stdout.split(/\\r?\\n/)', k];
const ERR = (n) => [n, "r.stderr.split('\\n')[0]", 'r.stderr.split(/\\r?\\n/)[0]'];
const SFI = (n) => [n, ".replace(/0x[0-9a-f]+ /g, '').replace(/ \\(sfi = 0x[0-9a-f]+\\)/g, '')", `.replace(/${A} /g, '').replace(/ \\(sfi = ${A}\\)/g, '')`];
const BRACE = (n, lead) => [n, `${lead}.map((l) => l.replace(/0x[0-9a-f]+ \\{0x[0-9a-f]+ /g, '{').replace(/0x[0-9a-f]+ /g, ''))`,
  `${lead.replace("split('\\n')", 'split(/\\r?\\n/)')}.map((l) => l.replace(/${A} \\{${A} /g, '{').replace(/${A} /g, ''))`];
const INL = (n, tail = '/') => [n, `/^Inlining 0x${tail}`, `/^Inlining ${A}${tail}`];
// memory scripts: a tmp() helper on the node:fs import line
const TMPH = " import { tmpdir } from 'node:os'; import { join } from 'node:path'; const tmp = (name) => join(tmpdir(), name);";
const FSI = (n, imp, extra = '') => [n, imp, imp + TMPH + extra];
const TQ = (n, k) => [n, /'\/tmp\/([^']+)'/g, "tmp('$1')", k];   // '/tmp/x' -> tmp('x')

const EDITS = {
  // compiler deep dive: the 17 scripts that re-run themselves, callforms.js and flags.mjs
  'compiler/bits-extra.mjs': [IMP2, P(48), ERR(49)],
  'compiler/builtins-inline.mjs': [IMP2, P(23), SPLIT(24), INL(24), SPLIT(25), SPLIT(26)],
  'compiler/callforms.js': [SPLIT(6), INL(7, '.*sum3/')],
  'compiler/calls.mjs': [IMP2, P(33), SPLIT(34), INL(36)],
  'compiler/deopt.mjs': [IMP2, P(64), SPLIT(65), SFI(66)],
  'compiler/deoptframe.mjs': [IMP2, P(11), SPLIT(12), SFI(14)],
  'compiler/deoptloop-var.mjs': [IMP2, P(32), SPLIT(34)],
  'compiler/deoptloop.mjs': [IMP2, P(15), SPLIT(16)],
  'compiler/escape.mjs': [IMP2, P(19), SPLIT(20), SPLIT(21)],
  'compiler/feedback.mjs': [IMP2, P(13), BRACE(15, "console.log(r.stdout.trim().split('\\n')")],
  'compiler/flags.mjs': [[13, '\\\\)\\\\n\\\\s+type', '\\\\)\\\\r?\\\\n\\\\s+type']],
  'compiler/fv.mjs': [IMP2, P(12)],
  'compiler/ic.mjs': [IMP2, [3, "import { readFileSync } from 'node:fs';", "import { readFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';"],
    [12, "const log = '/tmp/ic-lab.log';", "const log = join(tmpdir(), 'ic-lab.log');"], P(14), [15, "r.stdout.trim().split('\\n')", 'r.stdout.trim().split(/\\r?\\n/)']],
  'compiler/inline-var.mjs': [IMP2, P(23), [24, "const out = r.stdout.split('\\n');", 'const out = r.stdout.split(/\\r?\\n/);']],
  'compiler/inline.mjs': [IMP2, P(55), [56, "const out = r.stdout.split('\\n')", 'const out = r.stdout.split(/\\r?\\n/)'], BRACE(57, '    ')],
  'compiler/natural.mjs': [IMP2, P(36), ERR(37)],
  'compiler/osr.mjs': [IMP2, P(13), SPLIT(17), SFI(19)],
  'compiler/tierup.mjs': [IMP2, P(17)],
  'compiler/toobig.mjs': [IMP2, P(10)],
  // object deep dive
  'object/flags.mjs': [[5, '\\\\)\\\\n\\\\s+type', '\\\\)\\\\r?\\\\n\\\\s+type']],
  // memory deep dive: the six scripts that write to /tmp/
  'memory/lazy-events.mjs': [FSI(4, "import { writeFileSync, readFileSync, rmSync } from 'node:fs';"), TQ(12, 1), TQ(14, 1),
    [16, "'--logfile=/tmp/fe.log'", "`--logfile=${tmp('fe.log')}`"], [16, '`/tmp/${file}`', 'tmp(file)'], TQ(18, 1), TQ(24, 1)],
  'memory/hint-variants.mjs': [FSI(2, "import { writeFileSync, readFileSync, rmSync } from 'node:fs';"), TQ(4, 1), TQ(5, 1), TQ(6, 1),
    [7, "writeFileSync('/tmp/viavm.js',", "writeFileSync(tmp('viavm.js'),"], TQ(8, 1),
    [10, "'--logfile=/tmp/fe.log'", "`--logfile=${tmp('fe.log')}`"], TQ(11, 1), TQ(12, 1),
    TQ(14, 1), TQ(15, 1), TQ(16, 2), TQ(17, 1), TQ(18, 2), TQ(19, 2)],
  'memory/code-cache.mjs': [FSI(4, "import { writeFileSync } from 'node:fs';"), TQ(10, 1), TQ(11, 1), TQ(25, 1), TQ(26, 2), TQ(27, 2), TQ(28, 2),
    TQ(30, 1), TQ(31, 2), TQ(33, 1), TQ(34, 2), TQ(36, 2), TQ(38, 2), TQ(41, 2), TQ(42, 1), TQ(43, 1)],
  'memory/compile-cache.mjs': [FSI(5, "import { writeFileSync, rmSync, readdirSync } from 'node:fs';", " import { pathToFileURL } from 'node:url';"),
    TQ(11, 1), TQ(12, 1), [17, "await import('/tmp/big.mjs');", "await import(${JSON.stringify(pathToFileURL(tmp('big.mjs')).href)});"],
    TQ(21, 1), TQ(27, 2), TQ(28, 1), TQ(29, 1), TQ(30, 1), TQ(31, 1)],
  'memory/snapshot.mjs': [FSI(4, "import { writeFileSync, statSync } from 'node:fs';"), TQ(19, 1), TQ(20, 1), TQ(25, 2), TQ(26, 1), TQ(29, 2)],
  'memory/lazy-timing.mjs': [FSI(4, "import { writeFileSync } from 'node:fs';"), TQ(15, 1), [28, '`/tmp/gen-${wrap}-${share}.js`', 'tmp(`gen-${wrap}-${share}.js`)'], TQ(30, 1)],
  // engine catalog: the .sh scripts
  'engine/mega.sh': [[1, 'cd /tmp', null], [2, 'node /work/mega.mjs', 'node mega.mjs'], [3, '/work/mega.mjs', 'mega.mjs'], [7, '/work/five.mjs', 'five.mjs']],
  'engine/constlet.sh': [[2, 's/\\(0x[0-9a-f]+ @ [0-9]+\\)//', 's/\\((0x[0-9a-f]+|[0-9A-F]{16}) @ [0-9]+\\)//']],
  'engine/big.sh': [[3, "sed -E 's/0x[0-9a-f]+ //'", "sed -E 's/(0x[0-9a-f]+|[0-9A-F]{16}) //'"]],
};

const docs = new Map();      // rel path -> { lines, eol }
const deletions = [];        // [rel, docIndex] applied last, bottom-up
const log = [];
for (const [key, edits] of Object.entries(EDITS)) {
  const [doc, name] = key.split('/');
  const entries = manifest.filter((m) => m.doc === doc && m.name === name && !m.duplicate);
  if (entries.length !== 1) throw new Error(`${key}: ${entries.length} manifest entries`);
  const m = entries[0];
  if (!docs.has(m.file)) {
    const text = fs.readFileSync(path.join(root, m.file), 'utf8');
    docs.set(m.file, { lines: text.split(/\r?\n/), eol: text.includes('\r\n') ? '\r\n' : '\n' });
  }
  const { lines } = docs.get(m.file);
  for (const [n, from, to, count = 1] of edits) {
    const i = m.line - 1 + n - 1;             // m.line: doc line (1-based) of the script's first line
    const before = lines[i];
    const found = typeof from === 'string' ? before.split(from).length - 1 : (before.match(from) ?? []).length;
    if (found !== count) throw new Error(`${key} line ${n} (doc line ${i + 1}): "${from}" found ${found} times, want ${count}\n  ${before}`);
    if (to === null) { if (before.trim() !== from) throw new Error(`${key} line ${n}: delete wants the whole line`); deletions.push([m.file, i]); log.push(`${m.file}:${i + 1} ${key}:${n} deleted: ${before}`); continue; }
    lines[i] = typeof from === 'string' ? before.split(from).join(to) : before.replace(from, to);
    log.push(`${m.file}:${i + 1} ${key}:${n}`);
  }
}
for (const [file, i] of deletions.sort((a, b) => b[1] - a[1])) docs.get(file).lines.splice(i, 1);
for (const [file, { lines, eol }] of docs) fs.writeFileSync(path.join(root, file), lines.join(eol));
console.log(log.join('\n'));
console.log(`${log.length} edits in ${Object.keys(EDITS).length} scripts, ${docs.size} docs`);
