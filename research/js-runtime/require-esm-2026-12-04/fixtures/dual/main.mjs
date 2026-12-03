import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
for (const name of ['dual-two', 'esm-only']) {
  const viaImport = await import(name);
  const viaRequire = require(name);
  viaImport.state.marked = true;
  console.log(`${name}: import gives ${viaImport.state.flavour}, require gives ${viaRequire.state.flavour} | same Thing class: ${viaImport.Thing === viaRequire.Thing} | new (import Thing) instanceof (require Thing): ${new viaImport.Thing() instanceof viaRequire.Thing} | mark set via import seen via require: ${viaRequire.state.marked === true}`);
}
