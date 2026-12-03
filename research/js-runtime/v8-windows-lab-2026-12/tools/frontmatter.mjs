// frontmatter.mjs: in a doc's front matter, appends one item to the applies-to list and sets last-updated and
// last-verified to the given date. Usage: node frontmatter.mjs <doc.md> <date> <applies-to item>
import fs from 'node:fs';
const [doc, date, item] = process.argv.slice(2);
const text = fs.readFileSync(doc, 'utf8');
const end = text.indexOf('\n---', 4);
let fm = text.slice(0, end);
if (!fm.includes(item)) fm = fm.replace(/^(applies-to: \[.*)\]\s*$/m, (_, a) => `${a}, ${JSON.stringify(item)}]`);
fm = fm.replace(/^last-updated: .*$/m, `last-updated: ${date}`).replace(/^last-verified: .*$/m, `last-verified: ${date}`);
fs.writeFileSync(doc, fm + text.slice(end));
console.log(fm.split('\n').filter((l) => /^(applies-to|last-)/.test(l)).map((l) => l.slice(-160)).join('\n'));
