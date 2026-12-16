// Reads an HTML document on stdin and prints where each <title> sits relative to </head> and <body>.
let html = ''
for await (const chunk of process.stdin) html += chunk
const headEnd = html.indexOf('</head>')
const bodyStart = html.search(/<body[\s>]/)
console.log(`bytes=${html.length} </head> at ${headEnd}, <body at ${bodyStart}`)
const re = /<title[^>]*>[^<]*<\/title>/g
let m, n = 0
while ((m = re.exec(html))) {
  n++
  const where = headEnd >= 0 && m.index < headEnd ? 'inside <head>' : bodyStart >= 0 && m.index > bodyStart ? 'inside <body>' : 'elsewhere'
  console.log(`title #${n} at ${m.index}: ${m[0]} -> ${where}`)
  console.log(`  context: ${html.slice(Math.max(0, m.index - 80), m.index + m[0].length + 40).replace(/\n/g, ' ')}`)
}
if (n === 0) console.log('no <title> element in the HTML')
