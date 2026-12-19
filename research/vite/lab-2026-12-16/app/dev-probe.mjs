import { createServer } from 'vite'
const server = await createServer({ logLevel: 'info', server: { port: 5198 } })
await server.listen()
const base = 'http://localhost:5198'
const main = await (await fetch(base + '/src/main.js')).text()
const dep = main.match(/from "([^"]*lodash-es[^"]*)"/)[1]
console.log('rewritten import:', dep)
const r = await fetch(base + dep)
console.log('dep status', r.status, 'cache-control', r.headers.get('cache-control'))
const css = await fetch(base + '/src/card.module.css'); console.log('css as', css.headers.get('content-type'))
await server.close()
