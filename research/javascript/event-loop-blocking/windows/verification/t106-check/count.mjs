// Rough count of measured values (a single number or an a–b range counts as one value) in RESULTS.md,
// per section, Windows table cells only (columns or rows labelled macOS excluded). Usage: node count.mjs <RESULTS.md>
import fs from 'node:fs';
const lines = fs.readFileSync(process.argv[2], 'utf8').split(/\r?\n/);
const VAL = /(?<![\w`.])−?\d[\d,]*(?:\.\d+)?(?:\s*(?:–|to)\s*−?\d[\d,]*(?:\.\d+)?)?/g;
let sec = 'pre'; let header = null; const tab = {}; const prose = {};
for (const l of lines) {
  const m = l.match(/^#{2,3} (\d+(?:\.\d+)?)/); if (m) { sec = '§' + m[1]; header = null; continue; }
  if (l.startsWith('|')) {
    const cells = l.split('|').slice(1, -1).map((c) => c.trim());
    if (/^-+$/.test(cells[0]?.replace(/[-:]/g, '-') ?? '')) continue;
    if (!header) { header = cells; continue; }
    if (/macOS/.test(cells[0])) continue;
    let n = 0; cells.forEach((c, i) => { if (i === 0 || /macOS/.test(header[i] || '')) return; n += (c.replace(/`[^`]*`/g, '').match(VAL) || []).length; });
    tab[sec] = (tab[sec] || 0) + n;
  } else { header = null; if (l.trim()) prose[sec] = (prose[sec] || 0) + (l.replace(/`[^`]*`/g, '').match(VAL) || []).length; }
}
console.log('section: table values (Windows cells) / prose numbers (all, incl. macOS quotes, dates, sizes)');
for (const s of [...new Set([...Object.keys(tab), ...Object.keys(prose)])]) console.log(`${s}: ${tab[s] || 0} / ${prose[s] || 0}`);
