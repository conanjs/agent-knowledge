// Reproduces the lock queue and runs the deep dive's monitoring queries verbatim. Usage: node artifact.mjs <version>
import { runScenarios, sleep } from './lib.mjs';

const WHO = `SELECT a.pid, a.application_name AS app, a.state, a.wait_event_type, a.wait_event,
       pg_blocking_pids(a.pid) AS blocked_by, left(a.query, 40) AS query
FROM pg_stat_activity a
WHERE a.datname = current_database() AND a.pid <> pg_backend_pid() AND a.backend_type = 'client backend'
ORDER BY a.pid`;
const LOCKS = `SELECT l.pid, l.locktype, l.relation::regclass AS rel, l.mode, l.granted,
       l.waitstart IS NOT NULL AS has_waitstart
FROM pg_locks l
WHERE l.relation = 'q'::regclass
ORDER BY l.pid`;

const scenarios = {
  async monitoringQueries(lab, a) {
    await a.q('DROP TABLE IF EXISTS q; CREATE TABLE q (id int); INSERT INTO q VALUES (1)', [], { quiet: true });
    const s1 = await lab.session('reader-1');
    const s2 = await lab.session('migration');
    const s3 = await lab.session('reader-2');
    await s1.q('BEGIN');
    await s1.q('SELECT count(*) FROM q');
    const p2 = s2.q('ALTER TABLE q ADD COLUMN c int');
    await sleep(300);
    const p3 = s3.q('SELECT count(*) FROM q');
    await sleep(500);
    await a.q(WHO, [], { label: 'WHO-IS-WAITING query' });
    await a.q(LOCKS, [], { label: 'pg_locks on q' });
    await s1.q('COMMIT');
    await p2;
    await p3;
  },
};

await runScenarios(process.argv[2], scenarios);
