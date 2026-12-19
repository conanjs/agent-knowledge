import fs from 'node:fs';
import crypto from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {RUNTIMES,limitsOf,sandboxOf,blocksOf} from '../../../frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs';
const out='research/judge-leftovers-2026-12-19/judge-codex-t5',inp=`${out}/auth-d3c6/verdicts/round-1.input`;
const old=execFileSync('git',['show','36f22360^:frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs'],{encoding:'utf8'});
const table=old.slice(old.indexOf('export const RUNTIMES'),old.indexOf('/** Parse a fence')).replaceAll('export ','');
const parent=Function(`${table}; return {RUNTIMES,limitsOf};`)();
const comparisons=[];
for(const runtime of Object.keys(parent.RUNTIMES)){
 const lim=parent.limitsOf(runtime);
 const oldFlags=['--network','none','--read-only','--tmpfs',`/tmp:rw,exec,nosuid,size=${lim.tmpfs}`,'--cpus',lim.cpus,'--memory',lim.memory,'--pids-limit',String(lim.pids),'--cap-drop','ALL','--security-opt','no-new-privileges','--user','65534:65534'];
 assert.deepEqual(sandboxOf(runtime),oldFlags);assert.deepEqual(limitsOf(runtime),lim);
 assert.equal(RUNTIMES[runtime].image,parent.RUNTIMES[runtime].image);
 comparisons.push({runtime,identical_flags:true,identical_limits:true,identical_image:true});
}
const hashChecks=[];
for(const p of JSON.parse(fs.readFileSync(`${inp}/harness.json`)).probes){const hash=crypto.createHash('sha256').update(fs.readFileSync(`${inp}/probes/${p.file}`)).digest('hex').slice(0,12);assert.equal(hash,p.block_sha);hashChecks.push({probe:p.probe_id,hash,matched:true});}
for(const name of ['harness-probes','browser-probe-claude']){
 const src=`research/judge-leftovers-2026-12-19/${name}`;
 for(const b of blocksOf(fs.readFileSync(`${src}/doc.md`,'utf8')).blocks){if(!['probe-04','probe-05','probe-06'].includes(b.attrs.id))continue;assert.equal(b.code,fs.readFileSync(`${inp}/probes/${b.attrs.id}.js`,'utf8'));}
}
const full=fs.readFileSync(`${inp}/local/full-doc.md`,'utf8').split('\n').filter(l=>!l.startsWith('- Verified:')).join('\n');
const marks={verified:(full.match(/✅/g)??[]).length,unverified:(full.match(/⚠️/g)??[]).length};assert.equal(marks.verified,32);assert.equal(marks.unverified,0);
const validator=spawnSync(process.execPath,['frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs'],{encoding:'utf8'});
fs.writeFileSync(`${out}/validator.log`,validator.stdout+validator.stderr);
const diff=spawnSync('git',['diff','--check'],{encoding:'utf8'});
fs.writeFileSync(`${out}/diff-check.log`,diff.stdout+diff.stderr);
const checks={date:'2026-12-19',node:process.version,comparisons,hashChecks,marks,validator_exit:validator.status,diff_check_exit:diff.status};
fs.writeFileSync(`${out}/checks.json`,JSON.stringify(checks,null,2)+'\n');console.log(JSON.stringify(checks,null,2));console.log(validator.stdout.slice(-500));
