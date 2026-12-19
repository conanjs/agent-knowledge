// TypeORM 1.1.4, pg 8.23.1, PostgreSQL 18.7: what dataSource.query() and manager.query() resolve to for raw SQL.
// The server is the image's own (kb-with-postgres), reached on the Unix socket in /tmp.
const { DataSource } = require('typeorm');
const ds = new DataSource({ type: 'postgres', host: '/tmp', username: 'postgres', database: 'postgres' });
const show = (label, v) => console.log(`${label}: ${JSON.stringify(v)}`);
(async () => {
  await ds.initialize();
  const [{ server_version }] = await ds.query('SHOW server_version');
  console.log(`typeorm ${require('/node_modules/typeorm/package.json').version}, pg ${require('pg/package.json').version}, PostgreSQL ${server_version}`);
  await ds.query('CREATE TABLE t (id int PRIMARY KEY, n int NOT NULL)');
  await ds.query('INSERT INTO t VALUES (1, 0)');
  const none = await ds.query('UPDATE t SET n = n + 1 WHERE id = $1 RETURNING *', [2]);
  show('UPDATE … RETURNING, no row matched', none);
  show('UPDATE … RETURNING, one row', await ds.query('UPDATE t SET n = n + 1 WHERE id = $1 RETURNING *', [1]));
  show('manager.query(UPDATE … RETURNING), one row', await ds.manager.query('UPDATE t SET n = n + 1 WHERE id = $1 RETURNING *', [1]));
  show('INSERT … RETURNING', await ds.query('INSERT INTO t VALUES (2, 0) RETURNING id'));
  show('SELECT', await ds.query('SELECT id, n FROM t ORDER BY id'));
  show('DELETE … RETURNING', await ds.query('DELETE FROM t WHERE id = $1 RETURNING id', [2]));
  await ds.destroy();
  console.log(`result: UPDATE … RETURNING with no row matched resolved to ${JSON.stringify(none)}, so rows.length === 0 was ${none.length === 0}`);
})();
