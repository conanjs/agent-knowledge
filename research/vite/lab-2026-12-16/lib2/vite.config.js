import { resolve } from 'node:path'
export default { build: { lib: { entry: resolve(import.meta.dirname, 'lib/main.js'), name: 'MyLib', fileName: 'my-lib' } } }
