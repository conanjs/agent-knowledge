// Prints a variable that only the --env-file could have set.
console.log('LAB_SECRET from --env-file =', process.env.LAB_SECRET);
try { require('node:fs').readFileSync('secret/app.env'); console.log('readFileSync secret/app.env: OK'); }
catch (e) { console.log('readFileSync secret/app.env:', e.code); }
