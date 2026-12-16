import { createServer } from 'vite'
const server = await createServer({ logLevel: 'silent', server: { port: 5199 } })
await server.listen()
const r = await fetch('http://localhost:5199/src/main.js'); const body = await r.text()
console.log('status', r.status, 'cache-control', r.headers.get('cache-control'))
console.log(body.split('\n')[0])
const v = await fetch('http://localhost:5199/@id/__x00__virtual:hello'); console.log('virtual', v.status, (await v.text()).split('\n')[0])
await server.close()
