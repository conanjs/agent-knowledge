import fs from 'node:fs';
for (const f of process.argv.slice(2)) {
  let h = fs.readFileSync(f, 'utf8');
  h = h.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
  h = h.replace(/<(br|\/p|\/div|\/h\d|\/li|\/tr|\/pre|\/dt|\/dd|\/table)[^>]*>/gi, '\n').replace(/<(td|th)[^>]*>/gi, ' | ');
  h = h.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  h = h.split('\n').map(s => s.replace(/[ \t]+/g, ' ').trim()).filter((s, i, a) => s || (a[i-1] && a[i-1].trim())).join('\n');
  fs.writeFileSync(f.replace(/\.html$/, '.txt'), h);
  console.log(f, h.length);
}
