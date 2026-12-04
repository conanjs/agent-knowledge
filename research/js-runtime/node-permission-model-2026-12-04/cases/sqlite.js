// Opens an SQLite file outside the fs.read grant.
const { DatabaseSync } = require('node:sqlite');
try {
  const db = new DatabaseSync(process.argv[2], { readOnly: true });
  console.log('sqlite open + query:', JSON.stringify(db.prepare('select v from t').all()));
} catch (e) { console.log('sqlite:', e.code, e.message); }
