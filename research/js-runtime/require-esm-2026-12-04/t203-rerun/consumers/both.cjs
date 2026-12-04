// T-203: a CommonJS consumer that loads each package of the lab's dual fixture through require() and import().
// Unlike ../../fixtures/dual/main.mjs, each load is caught, so a version without require(esm) still reports both packages.
(async () => {
  console.log(`node ${process.version} | process.features.require_module = ${process.features.require_module}`);
  for (const name of ['dual-two', 'esm-only']) {
    let viaRequire, viaImport, rErr, iErr;
    try { viaRequire = require(name); } catch (e) { rErr = `${e.code} | ${e.message.split('\n')[0]}`; }
    try { viaImport = await import(name); } catch (e) { iErr = `${e.code} | ${e.message.split('\n')[0]}`; }
    const parts = [
      `${name}:`,
      `require -> ${viaRequire ? `${viaRequire.state.flavour} file` : `threw ${rErr}`}`,
      `import -> ${viaImport ? `${viaImport.state.flavour} file` : `threw ${iErr}`}`,
    ];
    if (viaRequire && viaImport) {
      viaImport.state.marked = true;
      parts.push(
        `same Thing class: ${viaImport.Thing === viaRequire.Thing}`,
        `new (import Thing) instanceof (require Thing): ${new viaImport.Thing() instanceof viaRequire.Thing}`,
        `mark set via import seen via require: ${viaRequire.state.marked === true}`,
      );
    }
    console.log(parts.join(' | '));
  }
})();
