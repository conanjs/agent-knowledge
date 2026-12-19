// How the knowledge validator runs on a scenario's fixture copy (specs/001).
import path from 'node:path';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Then } from '@cucumber/cucumber';
import { codesFromCalls, registerTool, repo } from '../../cucumber-support/tools.mjs';

const validator = 'frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs';

registerTool('validate-knowledge', {
  fixture: 'frameworks/knowledge/tools/validate-knowledge/tests/fixtures/base',
  run: (world, extra) => ({
    file: process.execPath,
    args: [path.join(repo, validator), world.at('knowledge'), ...extra],
  }),
  header: /^knowledge validate: /,
  quietPass: 'PASS (0 warning(s))',
  codes: () => codesFromCalls(validator),
  rules: 'frameworks/knowledge/schemas',
});

// The judge cannot read outside INPUT, so its embedded map must track the schema's map.
Then('the judge knowledge-doc section map agrees with the schema', function () {
  const rows = (file, header) => {
    const text = fs.readFileSync(path.join(repo, file), 'utf8');
    const start = text.indexOf(header);
    assert.ok(start >= 0, `${file}: section-map table not found`);
    return text.slice(start).split(/\r?\n/).slice(2).reduce((table, line) => {
      if (table.done) return table;
      if (!line.trim().startsWith('|')) return { ...table, done: true };
      table.rows.push(line.trim().split('|').slice(1, -1).map((cell) => cell.trim()));
      return table;
    }, { rows: [], done: false }).rows;
  };
  const roles = { 'Mental model': '1', Mechanism: '3', 'Worked examples': '4', Reference: '5', Pitfalls: '6', Envelope: '—' };
  const schema = rows('frameworks/knowledge/schemas/_system.md', '| Role | Deep-dive heading | knowledge-doc headings | Allowed ranks |')
    .map(([role, , headings, ranks]) => [roles[role], headings, ranks.replace('Rank 6 warns', '6 is a SOFT_WARN').replace('not checked', 'Envelope')]);
  const judge = rows('frameworks/knowledge/agents/knowledge-judge/body.md', '| Role | knowledge-doc headings | Allowed ranks |');
  assert.equal(schema.length, 6, 'expected all six schema roles');
  assert.deepEqual(judge, schema, 'judge and schema knowledge-doc section maps differ');
});
