import { readFileSync } from 'node:fs'
import path from 'path'
import { chunk } from 'lodash-es'
export function render() { return `<p>${JSON.stringify(chunk([1, 2, 3], 2))} ${typeof readFileSync} ${path.sep.length} SSR=${import.meta.env.SSR}</p>` }
