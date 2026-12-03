// Does Vite 8's Oxc transform (used by Vitest 5) emit design:paramtypes for src/cats.ts? Prints the tsconfig setting and the answer.
import { readFileSync } from 'node:fs';
import { transformWithOxc } from 'vite';
const tsconfig = JSON.parse(readFileSync('tsconfig.json', 'utf8'));
const { code } = await transformWithOxc(readFileSync('src/cats.ts', 'utf8'), '/lab/src/cats.ts');
console.log(`tsconfig emitDecoratorMetadata=${tsconfig.compilerOptions.emitDecoratorMetadata}; output has design:paramtypes: ${code.includes('design:paramtypes')}; legacy decorator helper: ${/__decorate|_decorate/.test(code)}`);
