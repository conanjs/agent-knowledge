import { createServer } from 'vite'
import { appendFileSync } from 'node:fs'
const server = await createServer({ logLevel: 'silent', server: { port: 5197 } })
await server.listen()
const base = 'http://localhost:5197'
for (const p of ['/', '/src/main.js', '/src/a.js', '/src/b.js']) await fetch(base + p)
const ws = new WebSocket('ws://localhost:5197/', 'vite-hmr')
const msgs = []
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.type !== 'connected' && m.type !== 'ping') msgs.push(m) }
await new Promise((r) => (ws.onopen = r))
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
await wait(500)
appendFileSync('src/b.js', '// edit\n'); await wait(1500)
console.log('after editing b.js (self-accepting):', JSON.stringify(msgs.splice(0)))
appendFileSync('src/a.js', '// edit\n'); await wait(1500)
console.log('after editing a.js (no accept):', JSON.stringify(msgs.splice(0)))
ws.close(); await server.close()
