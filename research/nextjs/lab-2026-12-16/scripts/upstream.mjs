// Tiny upstream for run D: counts and logs every request.
import http from 'node:http'
let hit = 0
http
  .createServer((req, res) => {
    hit += 1
    console.log(`[upstream] hit #${hit} ${req.method} ${req.url}`)
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify({ hit }))
  })
  .listen(Number(process.env.UPSTREAM_PORT ?? 34111), '127.0.0.1', () => console.log('[upstream] listening'))
