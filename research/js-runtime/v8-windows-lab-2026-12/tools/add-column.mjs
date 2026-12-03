// add-column.mjs: appends one column to a Markdown table of a doc. The table is the one whose header line starts with
// <header prefix>; each body row gets the value whose key is a substring of the row's first cell (first match wins).
// Usage: node add-column.mjs <doc.md> <header prefix> <column title> <values.json>
// Fails (exit 1) when a row finds no value, so no row is left without a cell.
import fs from 'node:fs';
const [doc, prefix, title, valuesFile] = process.argv.slice(2);
const values = JSON.parse(fs.readFileSync(valuesFile, 'utf8'));
const text = fs.readFileSync(doc, 'utf8');
const nl = text.includes('\r\n') ? '\r\n' : '\n';
const lines = text.split(nl);
const h = lines.findIndex((l) => l.startsWith(prefix));
if (h < 0) { console.error(`no table header starting with: ${prefix}`); process.exit(1); }
if (lines[h].includes(`| ${title} |`)) { console.error('column already there'); process.exit(1); }
lines[h] = lines[h].replace(/\|\s*$/, `| ${title} |`);
lines[h + 1] = lines[h + 1].replace(/\|\s*$/, '|---|');
const missing = [];
for (let i = h + 2; i < lines.length && lines[i].startsWith('|'); i++) {
  const first = lines[i].split('|')[1];
  const key = Object.keys(values).find((k) => first.includes(k));
  if (!key) { missing.push(first.trim()); continue; }
  lines[i] = lines[i].replace(/\|\s*$/, `| ${values[key]} |`);
}
if (missing.length) { console.error(`rows without a value: ${missing.join(' ; ')}`); process.exit(1); }
fs.writeFileSync(doc, lines.join(nl));
console.log(`added "${title}" to ${lines.slice(h + 2).findIndex((l) => !l.startsWith('|'))} rows`);
