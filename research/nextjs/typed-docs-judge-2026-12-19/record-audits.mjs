import fs from 'node:fs';
import {writeV} from './write-verdict.mjs';
const base='research/nextjs/typed-docs-judge-2026-12-19/';
async function run(slug, rows){const i=base+slug+'/verdicts/round-3.input/';const c=JSON.parse(fs.readFileSync(i+'claims.json')).claims;const decisions=rows.map(([f,l,v='entails',note=''],n)=>[c[n].id,v,f,l,f?fs.readFileSync(i+f,'utf8').split(/\r?\n/)[l-1].trim().split(/\s+/).slice(0,28).join(' '):'Local lab and app reports are not harness probes: not checkable under judge step 4.',note]);await writeV(slug,decisions);}
await run('r3-patch-round-2-audit',[
['cache/804c423b8258.txt',149],['cache/2f3a334d36e7.txt',191],['cache/2d9f1d7b6bb0.txt',321],['cache/3ca9e5fc0045.txt',728],['cache/6564fbd2c5af.txt',308],['cache/6564fbd2c5af.txt',308],['harness.json',1,'observed','probe-02 computes membership and own membership, with harness status pass on node:24.22.1-alpine. en=true nl=true de=false toString=true constructor=true | hasOwn toString=false']]);
const bp=base+'r3-patch-round-2-audit/verdicts/round-3.json';const b=JSON.parse(fs.readFileSync(bp));b.claim_checks.at(-1).probe='probe-02';b.claim_checks.at(-1).page_says='en=true nl=true de=false toString=true constructor=true | hasOwn toString=false';fs.writeFileSync(bp,JSON.stringify(b,null,2)+'\n');
await run('../app-findings-judge-2026-12-19',[
['cache/a907ee5a7924.txt',306], [null,0,'not_checkable','Raw lab output confirms the reported run, but the judge requires a passing harness probe for observed.'],[null,0,'not_checkable','App report is a local artifact.'],['cache/710e8089a449.txt',371],[null,0,'not_checkable','The timing conclusion rests on the raw lab, not a harness probe.']]);
