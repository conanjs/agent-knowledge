import { runScenarios, sleep } from './lib.mjs';
await runScenarios(process.argv[2], {
  async twoCreateIndex(lab, a) {
    await a.q('DROP TABLE IF EXISTS ci; CREATE TABLE ci (a int, b int); INSERT INTO ci SELECT g, g FROM generate_series(1, 1000) g', [], { quiet: true });
    const s1 = await lab.session('S1');
    const s2 = await lab.session('S2');
    await s1.q('BEGIN');
    await s1.q('CREATE INDEX ci_a ON ci (a)');
    await s2.q('BEGIN');
    await s2.q(`SET LOCAL lock_timeout = '1s'`);
    await s2.q('CREATE INDEX ci_b ON ci (b)');
    await a.q(`SELECT a.application_name AS app, l.locktype, l.mode, l.granted FROM pg_locks l JOIN pg_stat_activity a USING (pid) WHERE l.relation = 'ci'::regclass ORDER BY 1, 3`);
    await s2.q('COMMIT');
    await s1.q('COMMIT');
    await a.q(`SELECT string_agg(indexname, ',' ORDER BY indexname) FROM pg_indexes WHERE tablename = 'ci'`);
  },
});
