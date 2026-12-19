import { exactRegex } from '@rolldown/pluginutils'

export default function appInfo(options = {}) {
  const version = options.version ?? '0.0.0'
  const publicId = 'virtual:app-info'
  const resolvedId = '\0' + publicId
  const main = { name: 'vite-plugin-app-info' }
  main.resolveId = { filter: { id: exactRegex(publicId) }, handler: () => resolvedId }
  main.load = {
    filter: { id: exactRegex(resolvedId) },
    handler: () => `export const version = ${JSON.stringify(version)}`,
  }
  main.transform = {
    filter: {
      id: { include: /\.[jt]sx?$/, exclude: /\/node_modules\// },
      code: { include: '__APP_VERSION__' },
    },
    handler(code) {
      if (!code.includes('__APP_VERSION__')) return
      return { code: code.replaceAll('__APP_VERSION__', JSON.stringify(version)) }
    },
  }
  const dev = {
    name: 'vite-plugin-app-info:dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url !== '/__app-info') return next()
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ version }))
      })
      server.ws.on('connection', () => server.ws.send('app-info:hello', { version }))
    },
  }
  return [main, dev]
}
