import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
const root='research/judge-leftovers-2026-12-19/judge-codex-browser', base='research/judge-leftovers-2026-12-19';
const docs=execFileSync('git',['diff-tree','--no-commit-id','--name-only','-r','4eebadb0'],{encoding:'utf8'}).trim().split('\n').filter(p=>p.startsWith('knowledge/'));
const indices=[];
function scan(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(p.includes('judge-codex-browser'))continue;if(e.isDirectory())scan(p);else if(e.name==='sources.json'){try{for(const s of JSON.parse(fs.readFileSync(p,'utf8')))if(s.cache&&fs.existsSync(path.join(dir,s.cache)))indices.push({...s,origin:path.join(dir,s.cache)});}catch{}}}}
scan('research');
const h1=JSON.parse(fs.readFileSync(`${base}/browser-round-claude/verdicts/round-1.harness.json`));
const h2=JSON.parse(fs.readFileSync(`${base}/browser-round-claude/verdicts/round-2.harness.json`));
const withoutLine=p=>Object.fromEntries(Object.entries(p).filter(([k])=>k!=='line'));
const consistency=h2.probes.map(p=>{
 const old=h1.probes.find(q=>q.probe_id===p.probe_id);
 return {id:p.probe_id,hash:crypto.createHash('sha256').update(fs.readFileSync(`${base}/browser-round-claude/probes/${p.file}`)).digest('hex').slice(0,12),recorded:p.block_sha,pass:p.status==='pass'&&p.stdout.includes(p.expect.slice(7)),evidence_unchanged_from_round1:p.probe_id==='probe-21'?null:JSON.stringify(withoutLine(p))===JSON.stringify(withoutLine(old))};
});
fs.writeFileSync(`${root}/consistency.json`,JSON.stringify({runtimes_unchanged:JSON.stringify(h1.runtimes)===JSON.stringify(h2.runtimes),probes:consistency},null,2)+'\n');
for(const doc of docs){
 const name=path.basename(doc,'.md'),run=`${root}/${name}`;fs.mkdirSync(`${run}/cache`,{recursive:true});fs.mkdirSync(`${run}/verdicts`,{recursive:true});
 const full=fs.readFileSync(doc,'utf8'),lines=full.split('\n');fs.writeFileSync(`${run}/doc.md`,full);
 const urls=[...full.matchAll(/https?:\/\/[^\s)>\]`"'|]+/g)].map(m=>m[0].replace(/[.,;:]+$/,'').split('#')[0]);
 const sources=[];for(const u of new Set(urls)){const s=indices.find(s=>(s.normalized??s.url).split('#')[0]===u);if(s){const {origin,...entry}=s;fs.copyFileSync(origin,`${run}/${s.cache}`);sources.push(entry);}}
 fs.writeFileSync(`${run}/sources.json`,JSON.stringify(sources,null,2)+'\n');
 const merged={...h2,probes:[],runtimes:{...h2.runtimes}};fs.mkdirSync(`${run}/probes`,{recursive:true});
 for(const m of full.matchAll(/\]\((\.\.\/[^)]+\/probes\/(probe-\d+)\.js)\)/g)){const p=path.resolve(path.dirname(doc),m[1]);fs.copyFileSync(p,`${run}/probes/${m[2]}.js`);const home=path.dirname(path.dirname(p));const h=home.endsWith('browser-round-claude')?h2:JSON.parse(fs.readFileSync(`${home}/verdicts/round-1.harness.json`));merged.probes.push(h.probes.find(q=>q.probe_id===m[2]));Object.assign(merged.runtimes,h.runtimes);}
 fs.writeFileSync(`${run}/verdicts/round-1.harness.json`,JSON.stringify(merged,null,2)+'\n');
 execFileSync(process.execPath,['frameworks/knowledge/tools/evaluate-research/evaluate-research.mjs','stage1',run,'1'],{stdio:'inherit'});
 const input=`${run}/verdicts/round-1.input`;fs.mkdirSync(`${input}/local`,{recursive:true});for(const n of ['README.md','doc.md'])fs.copyFileSync(`${base}/browser-round-claude/${n}`,`${input}/local/browser-${n}`);for(const r of [1,2])fs.copyFileSync(`${base}/browser-round-claude/verdicts/round-${r}.harness.json`,`${input}/local/original-round-${r}.harness.json`);
 fs.copyFileSync(`${root}/consistency.json`,`${input}/local/consistency.json`);
 const diff=execFileSync('git',['diff','--unified=0','4eebadb0^','4eebadb0','--',doc],{encoding:'utf8'});let num=0;const added=new Set();for(const l of diff.split('\n')){const h=l.match(/^@@.*\+(\d+)/);if(h)num=+h[1];else if(l.startsWith('+')&&!l.startsWith('+++'))added.add(num++);else if(l.startsWith(' '))num++;}
 let heading='## Applicability',fence=false;const claims=[];for(let i=0;i<lines.length;i++){const l=lines[i];if(/^## /.test(l))heading=l;if(/^```/.test(l)){fence=!fence;continue;}if(!added.has(i+1)||!l.trim()||/^#|^\|[-| ]+\|$/.test(l))continue;if(fence||l.startsWith('| Step |')||l.startsWith('| Mutation |'))continue;claims.push({id:`C${claims.length+1}`,heading,line:i+1,doc,doc_line:i+1,claim:l,context:l,source:[...l.matchAll(/\[\^[\w-]+\]/g)].map(m=>m[0]).join(' ')});}
 // Output blocks and app setup prose are grounded together with the adjacent recorded-run claims.
 fs.writeFileSync(`${input}/claims.json`,JSON.stringify({sampled:true,note:'Exhaustive changed prose and table rows, including metadata and probe References. Changed output blocks are checked with their adjacent run claims. Full unchanged doc is context, not scope.',claims},null,2)+'\n');
 console.log(name,claims.length,'claims');
}
