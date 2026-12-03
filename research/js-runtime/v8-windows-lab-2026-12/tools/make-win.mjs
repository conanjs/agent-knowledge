// make-win.mjs: builds the Windows copies of the extracted lab scripts, and the 14.1-mask copies of the compiler doc.
// Usage: node make-win.mjs <lab root>
// scripts-win/<doc>/<name>: the script with only these changes, each on its own line, so no line number moves
//   (traces print line:column positions):
//   - `new URL(import.meta.url).pathname` -> `process.argv[1]`: on Windows the pathname is "/D:/...", and a child
//     `node /D:/...` fails with "Cannot find module 'D:\D:\...'" (checked 2026-12-02 on Node.js 24.22.1)
//   - "/tmp/" -> "<lab>/tmp/" (forward slashes): on Windows "/tmp/x" means "<current drive>:\tmp\x", which does not
//     exist here; the macOS runs of the doc likewise moved /tmp/ to a private folder
//   - ts.mjs: the TypeScript package "/ts" -> the local TypeScript 5.9.3 package
// scripts-b14/compiler/<base>.b14.<ext>: the doc's "14.1 masks" variant (section 6.4) of the twelve scripts that test
//   `& 64`: `& 64` -> `& 32`, `& 32` -> `& 16`, `& 32768` -> `& 16384`, `& 128` -> `& 64` (one pass, no chaining),
//   and `'AlwaysOptimize',` deleted; made from the Windows copy.
import fs from 'node:fs';
import path from 'node:path';

const lab = path.resolve(process.argv[2]).replace(/\\/g, '/');
const src = path.join(lab, 'scripts');
const win = path.join(lab, 'scripts-win');
const b14 = path.join(lab, 'scripts-b14', 'compiler');
const tsPkg = `${lab}/ts-pkg/node_modules/typescript`;
fs.rmSync(win, { recursive: true, force: true });
fs.rmSync(path.join(lab, 'scripts-b14'), { recursive: true, force: true });
fs.mkdirSync(b14, { recursive: true });
const report = [];
for (const doc of fs.readdirSync(src).filter((d) => fs.statSync(path.join(src, d)).isDirectory())) {
  fs.mkdirSync(path.join(win, doc), { recursive: true });
  for (const name of fs.readdirSync(path.join(src, doc))) {
    let t = fs.readFileSync(path.join(src, doc, name), 'utf8');
    const changes = [];
    const count = (re) => (t.match(re) ?? []).length;
    let k;
    if ((k = count(/new URL\(import\.meta\.url\)\.pathname/g))) { t = t.replace(/new URL\(import\.meta\.url\)\.pathname/g, 'process.argv[1]'); changes.push(`pathname x${k}`); }
    if (!name.endsWith('.sh') && (k = count(/\/tmp\//g))) { t = t.replace(/\/tmp\//g, `${lab}/tmp/`); changes.push(`/tmp/ x${k}`); }
    if (name === 'ts.mjs') { t = t.replace("('/ts')", `('${tsPkg}')`); changes.push('/ts'); }
    // import() of a path needs a file: URL on Windows (an absolute "D:/..." specifier is read as the URL scheme "d:")
    if ((k = count(new RegExp(`import\\('${lab}/tmp/`, 'g')))) { t = t.split(`import('${lab}/tmp/`).join(`import('file:///${lab}/tmp/`); changes.push(`import() x${k}`); }
    fs.writeFileSync(path.join(win, doc, name), t);
    if (changes.length) report.push(`${doc}/${name}: ${changes.join(', ')}`);
    if (doc === 'compiler' && /& (64|32|128|32768)\b|'AlwaysOptimize'/.test(t)) {
      const map = { 64: 32, 32: 16, 32768: 16384, 128: 64 };
      const v = t.replace(/& (64|32|128|32768)\b/g, (_, b) => `& ${map[b]}`).replace(/'AlwaysOptimize',\s?/g, '');
      const ext = path.extname(name);
      fs.writeFileSync(path.join(b14, name.slice(0, -ext.length) + '.b14' + ext), v);
      report.push(`compiler/${name}: b14 copy`);
    }
  }
}
fs.mkdirSync(path.join(lab, 'tmp'), { recursive: true });
console.log(report.join('\n'));
