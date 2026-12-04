for (const f of ['./untyped/lib.js', './commonjs/lib.js']) {
  try { console.log(f, '->', JSON.stringify(require(f))); }
  catch (e) { console.log(f, '-> threw', e.name, e.code ?? '', '|', e.message.split('\n')[0]); }
}
