import { createServer, createServerModuleRunner } from 'vite'
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' })
const a = await server.ssrLoadModule('/src/entry-server.js'); console.log('ssrLoadModule:', a.render())
const runner = createServerModuleRunner(server.environments.ssr)
const b = await runner.import('/src/entry-server.js'); console.log('runner.import:', b.render())
await runner.close(); await server.close()
