import { defineConfig } from 'vite'
import { resolve } from 'node:path'
export default defineConfig({ build: { lib: { entry: resolve(import.meta.dirname, 'lib/main.js'), name: 'MyLib', fileName: 'my-lib' } } })
