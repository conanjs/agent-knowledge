import { createServer } from 'vite'
import http from 'node:http'
const server = await createServer({ logLevel: 'silent', server: { port: 5194 } })
await server.listen()
const get = (path, host) => new Promise((r) => http.get({ host: 'localhost', port: 5194, path, headers: host ? { Host: host } : {} }, (res) => { let b = ''; res.on('data', (d) => (b += d)); res.on('end', () => r([res.statusCode, b.slice(0, 90).replace(/\s+/g, ' ')])) }))
const abs = process.cwd().replace(/\\/g, '/')
console.log('GET /.env ->', ...(await get('/.env')))
console.log('GET /@fs/<root>/.env ->', ...(await get('/@fs/' + abs + '/.env')))
console.log('GET /@fs/C:/Windows/win.ini ->', ...(await get('/@fs/C:/Windows/win.ini')))
console.log('GET / with Host: evil.example ->', ...(await get('/', 'evil.example')))
console.log('GET / with Host: localhost:5194 ->', (await get('/', 'localhost:5194'))[0])
await server.close(); process.exit(0)
