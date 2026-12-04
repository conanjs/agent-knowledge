// survey.mjs: list every <details> block of a doc with the fenced code blocks inside it (lang, first line, line count)
// and every "Run:" line, so the lab scripts and their commands can be extracted by hand-checked rules.
// Usage: node survey.mjs <doc.md> [fromLine] [toLine]
import fs from 'node:fs';
const [doc, from = '1', to = '999999'] = process.argv.slice(2);
const lines = fs.readFileSync(doc, 'utf8').replace(/\r\n/g, '\n').split('\n');
let inDetails = 0, summary = '';
for (let i = Number(from) - 1; i < Math.min(lines.length, Number(to)); i++) {
  const l = lines[i];
  if (/<details/.test(l)) { inDetails++; const s = (l + ' ' + (lines[i + 1] ?? '')).match(/<summary>(.*?)<\/summary>/); summary = s ? s[1] : ''; console.log(`\n${i + 1}: DETAILS ${summary.slice(0, 160)}`); }
  if (/<\/details>/.test(l)) inDetails = Math.max(0, inDetails - 1);
  const open = l.match(/^(`{3,})(\S*)(.*)$/);
  if (open) {
    let j = i + 1; while (j < lines.length && !lines[j].startsWith(open[1])) j++;
    const body = lines.slice(i + 1, j);
    if (open[2] !== 'text') console.log(`  ${i + 1}: \`\`\`${open[2]} (${body.length} lines) ${inDetails ? '' : '[outside details] '}| ${(body[0] ?? '').slice(0, 150)}`);
    else console.log(`  ${i + 1}: text (${body.length} lines)`);
    i = j; continue;
  }
  if (/^Run: /.test(l)) console.log(`  ${i + 1}: RUN ${l.slice(0, 220)}`);
}
