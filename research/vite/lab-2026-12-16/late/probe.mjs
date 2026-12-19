import { createServer } from 'vite'
const server = await createServer({ server: { port: 5195 }, logLevel: 'info', optimizeDeps: { force: true } })
await server.listen()
const b = 'http://localhost:5195'
const ws = new WebSocket('ws://localhost:5195/', 'vite-hmr'); const msgs = []
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (!['connected', 'ping'].includes(m.type)) msgs.push(m) }
await new Promise((r) => (ws.onopen = r))
await fetch(b + '/'); await fetch(b + '/src/main.js')
await new Promise((r) => setTimeout(r, 4000))
console.log('--- requesting a module not reachable from the entry, which imports a CJS dependency')
const late = await (await fetch(b + '/src/late.js')).text()
console.log('late.js line 1:', late.split('\n')[0].slice(0, 220))
await new Promise((r) => setTimeout(r, 12000))
console.log('ws messages:', JSON.stringify(msgs))
ws.close(); await server.close(); process.exit(0)
