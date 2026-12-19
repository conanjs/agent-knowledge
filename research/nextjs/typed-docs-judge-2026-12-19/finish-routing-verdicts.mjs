// Manually selected evidence positions after reading each round-3 INPUT; formats decisions only.
import fs from 'node:fs';
import {writeV} from './write-verdict.mjs';
const base='research/nextjs/typed-docs-judge-2026-12-19/';
async function record(slug, rows, extra=[]) {
 const input=base+slug+'/verdicts/round-3.input/';
 const decisions=rows.map((r,n)=>{const [file,line,v='entails',note='']=r;return ['S'+(n+1),v,file?'cache/'+file+'.txt':null,line,file?fs.readFileSync(input+'cache/'+file+'.txt','utf8').split(/\r?\n/)[line-1].trim().split(/\s+/).slice(0,28).join(' '):'Local artifacts only; not checkable under judge step 4.',note];});
 console.log(await writeV(slug,decisions,extra));
}
await record('rendering-modes-and-streaming',[
 ['f13b7501daa8',402],['6780609d4829',433],['f13b7501daa8',764],['8ac29bef0f41',191],['6780609d4829',363],['f13b7501daa8',313],['6780609d4829',437],['82ae4782619d',351],['258be5ad4bec',279],['f13b7501daa8',675],['f13b7501daa8',295],['85b839bb489a',465],['49b794a1499d',84],['49b794a1499d',292],['49b794a1499d',594],['d407ef1ea0a0',159],['d407ef1ea0a0',207],['d407ef1ea0a0',244],['f13b7501daa8',770],['f13b7501daa8',623],['49b794a1499d',19],['49b794a1499d',250]
],[{severity:'SOFT_WARN',section:'## Worked example',rule:'structure',evidence:'Label the source-derived blog and params examples as walkthroughs; remove A second run because no executed output is provided.'}]);
await record('server-and-client-components',[
 ['6780609d4829',405],['6780609d4829',295],['f66d8e2f74a8',314],['710e8089a449',482],['f66d8e2f74a8',316],['f66d8e2f74a8',626],['f66d8e2f74a8',535],['f66d8e2f74a8',535], [null,0,'no_cache','ReactFlight source has no saved text in this INPUT. Defer the quoted error to Task C with its separately fetched evidence.'],[null,0,'not_checkable','The app report cites only a local artifact, not a harness probe.'],['f66d8e2f74a8',318]
],[{severity:'SOFT_WARN',section:'## Worked example',rule:'structure',evidence:'Label the modal/cart sequence as a source walkthrough rather than a completed run.'}]);
