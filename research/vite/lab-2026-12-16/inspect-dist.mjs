// Prints the evidence a build left in <folder>/dist: file list, then the lines that back the README claims.
import fs from 'node:fs'; import path from 'node:path'
const dist = path.resolve(process.argv[2], 'dist')
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])
const files = walk(dist).map((f) => path.relative(dist, f).replaceAll('\\', '/')).sort()
console.log('files:', files.join(', '))
const show = (label, file, re, width = 160) => {
  const t = fs.readFileSync(path.join(dist, file), 'utf8'); const m = t.match(re)
  console.log(`${label} [${file}]:`, m ? m[0].slice(0, width) : 'NOT FOUND')
}
for (const f of files.filter((f) => f.endsWith('.js'))) {
  show('svg data URL', f, /["`]data:image\/svg\+xml,[^"`]{0,60}/)
  show('preload map', f, /__vite__mapDeps\.viaInlined|const __vite__mapDeps=[^;]*;?|m\.f\|\|\(m\.f=\[[^\]]*\]/)
  show("BASE_URL bracket", f, /\{BASE_URL:[^}]*\}\.BASE_URL/)
  show('BASE_URL exact', f, /`\/repo\/`/)
  show('inline css', f, /\.x\{color:green\}/)
  show('css module class', f, /_card_[a-z0-9]+_\d+/)
}
if (files.includes('index.html')) show('html script', 'index.html', /<script[^>]*src="[^"]*"/)
if (files.includes('.vite/manifest.json')) console.log('manifest:', fs.readFileSync(path.join(dist, '.vite/manifest.json'), 'utf8').replace(/\s+/g, ' '))
