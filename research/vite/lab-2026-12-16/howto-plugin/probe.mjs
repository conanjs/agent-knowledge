import { createServer } from 'vite'
const server = await createServer({ logLevel: 'silent', server: { port: 5196 } })
await server.listen()
const b = 'http://localhost:5196'
console.log('main.js:', (await (await fetch(b + '/src/main.js')).text()).split('\n').slice(0, 2).join(' | '))
console.log('virtual:', (await (await fetch(b + '/@id/__x00__virtual:app-info')).text()).split('\n')[0])
console.log('middleware:', await (await fetch(b + '/__app-info')).text())
const ws = new WebSocket('ws://localhost:5196/', 'vite-hmr')
const got = await new Promise((r) => { ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.type === 'custom') r(e.data) } })
console.log('ws:', got); ws.close(); await server.close()
