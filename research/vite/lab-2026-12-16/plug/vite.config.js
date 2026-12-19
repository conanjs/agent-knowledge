import { defineConfig } from 'vite'
const log = []
const mk = (name, extra = {}) => ({ name, ...extra,
  buildStart() { log.push(`${name}:buildStart`) },
  transform: { filter: { id: /main\.js$/ }, handler() { log.push(`${name}:transform`) } } })
export default defineConfig({
  plugins: [
    mk('normal'), mk('post', { enforce: 'post' }), mk('pre', { enforce: 'pre' }), mk('serveOnly', { apply: 'serve' }),
    { name: 'virtual', resolveId(id) { if (id === 'virtual:hello') return '\0virtual:hello' },
      load(id) { if (id === '\0virtual:hello') return "export default 'from virtual'" } },
    { name: 'report', closeBundle() { console.log('ORDER ' + log.join(' ')) }, buildEnd() { console.log('DEVLOG ' + log.join(' ')) } },
  ],
})
