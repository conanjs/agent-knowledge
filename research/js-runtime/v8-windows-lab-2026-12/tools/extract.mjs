// extract.mjs: writes every lab script embedded in the six V8 / Node.js docs to scripts/<doc>/<name>, and
// scripts/manifest.json with, per script, the doc line and every command the doc gives for it (verbatim).
// Usage: node extract.mjs <worktree root> <lab root>
// Rules: a <details> block names its scripts in its <summary> (Script <code>x.mjs</code>, Lab: <code>x.mjs</code>,
// Lab: x.mjs and y.mjs, Lab: name (a.mjs, b.mjs, c.sh), <code>x.mjs</code> (run as ...), "x.mjs and output"). The js
// blocks of the block map in order to the .mjs/.js names, the sh blocks to the .sh names; a js block whose first line
// is "// <name>.mjs" or "// <name>.mjs:" takes that name. Commands: "Run: `...`" lines, sh blocks, "$ node ..." lines
// in text blocks, and "run as <code>...</code>" in the summary.
import fs from 'node:fs';
import path from 'node:path';

const [root, lab] = process.argv.slice(2);
const DOCS = {
  compiler: 'knowledge/js-runtime/v8-compiler-pipeline-deep-dive.md',
  object: 'knowledge/js-runtime/v8-object-and-value-representation-deep-dive.md',
  memory: 'knowledge/js-runtime/v8-memory-and-startup-deep-dive.md',
  engine: 'knowledge/performance/code-review/problem-classes-javascript-engine.md',
  language: 'knowledge/performance/code-review/problem-classes-javascript-language.md',
  nodejs: 'knowledge/performance/code-review/problem-classes-nodejs-runtime.md',
};
// Blocks whose name the summary does not give in order (checked by hand against the doc text around them).
const OVERRIDES = { 'object@2453': 'litprobe.mjs', 'compiler@2667': 'smi30.js' };
const decode = (s) => s.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const manifest = [];

for (const [short, rel] of Object.entries(DOCS)) {
  const lines = fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n').split('\n');
  const outDir = path.join(lab, 'scripts', short);
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });
  // Section boundaries: the line of the "Other builds and versions" part, to tell body scripts from matrix probes.
  const matrixLine = lines.findIndex((l) => /Other builds and versions/.test(l)) + 1;
  for (let i = 0; i < lines.length; i++) {
    if (!/^<details/.test(lines[i])) continue;
    const start = i;
    const head = lines[i] + ' ' + (lines[i + 1] ?? '');
    const summaryRaw = head.match(/<summary>(.*?)<\/summary>/)?.[1] ?? '';
    const summary = decode(summaryRaw);
    // find the closing tag (no nesting in these docs)
    let end = i + 1; while (end < lines.length && !/<\/details>/.test(lines[end])) end++;
    const blocks = []; const commands = [];
    const runAs = summaryRaw.match(/run as <code>(.*?)<\/code>/);
    if (runAs) commands.push(decode(runAs[1]));
    for (let k = start; k < end; k++) {
      const open = lines[k].match(/^(`{3,})(\S*)/);
      if (open) {
        let j = k + 1; while (j < end && !lines[j].startsWith(open[1])) j++;
        const body = lines.slice(k + 1, j);
        blocks.push({ lang: open[2], line: k + 2, body });
        if (open[2] === 'sh' || open[2] === 'bash') for (const b of body) if (b.trim()) commands.push(b);
        if (open[2] === 'text') for (const b of body) if (/^\$ /.test(b)) commands.push(b.slice(2));
        k = j; continue;
      }
      const run = lines[k].match(/^Run: `([^`]+)`/);
      if (run) commands.push(run[1]);
    }
    const names = [...new Set([...summary.matchAll(/[\w-]+(?:\.[\w-]+)*\.(?:mjs|js|sh)\b/g)].map((m) => m[0]))];
    const jsNames = names.filter((n) => !n.endsWith('.sh'));
    const shNames = names.filter((n) => n.endsWith('.sh'));
    const jsBlocks = blocks.filter((b) => b.lang === 'js' || b.lang === 'mjs' || b.lang === 'javascript');
    const shBlocks = blocks.filter((b) => b.lang === 'sh' || b.lang === 'bash');
    const files = [];
    let n = 0;
    for (const b of jsBlocks) {
      const own = b.body[0]?.match(/^\/\/ ([\w-]+(?:\.[\w-]+)*\.(?:mjs|js))(?:\s+<[^>]*>)?(?::.*|\s*)$/)?.[1];
      const name = OVERRIDES[`${short}@${b.line}`] ?? (own ? own : jsNames[n++]);
      if (!name) { files.push({ name: null, line: b.line, note: 'js block without a name' }); continue; }
      files.push({ name, line: b.line, body: b.body });
    }
    if (shNames.length) shBlocks.forEach((b, idx) => { if (shNames[idx]) files.push({ name: shNames[idx], line: b.line, body: b.body }); });
    for (const f of files) {
      const entry = { doc: short, file: rel, summary, summaryLine: start + 1, inMatrixPart: matrixLine > 0 && start + 1 >= matrixLine, name: f.name, line: f.line, commands };
      if (f.name && f.body) {
        const target = path.join(outDir, f.name);
        if (fs.existsSync(target)) {
          const prev = fs.readFileSync(target, 'utf8');
          entry.duplicate = prev === f.body.join('\n') + '\n' ? 'same text as an earlier block' : 'DIFFERENT text from an earlier block: kept the first';
        } else fs.writeFileSync(target, f.body.join('\n') + '\n');
      } else entry.note = f.note;
      manifest.push(entry);
    }
    i = end;
  }
}
fs.writeFileSync(path.join(lab, 'scripts', 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
const byDoc = {};
for (const m of manifest) (byDoc[m.doc] ??= []).push(`${m.name ?? '(none)'}@${m.line}${m.inMatrixPart ? ' [matrix]' : ''}${m.duplicate ? ` [dup: ${m.duplicate}]` : ''}`);
for (const [d, l] of Object.entries(byDoc)) console.log(`${d} (${l.length}): ${l.join(', ')}`);
