// Opening the inspector from inside the process, and signalling another process.
try { require('node:inspector').open(0, '127.0.0.1'); console.log('inspector.open: OK'); }
catch (e) { console.log('inspector.open:', e.code); }
const pid = Number(process.argv[2]);
if (pid) {
  try { process._debugProcess(pid); console.log(`process._debugProcess(${'<target pid>'}): returned without error`); }
  catch (e) { console.log('process._debugProcess:', e.code, e.message); }
}
