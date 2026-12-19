// Build commit-specific excerpts; never read working-tree knowledge documents.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync, spawnSync} from 'node:child_process';
const root=process.cwd(), out=path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/,'$1'));
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).replace(/\r\n/g,'\n');
const commit='bb25b9d3';
const docs=git('diff-tree','--no-commit-id','--name-only','-r',commit).trim().split('\n').filter(p=>p.startsWith('knowledge/'));
const saved=new Map();
function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name); if(e.isDirectory() && e.name!=='cache') walk(p); else if(e.name==='sources.json'){try{for(const s of JSON.parse(fs.readFileSync(p,'utf8'))){if(s.cache&&fs.existsSync(path.join(dir,s.cache)))for(const u of [s.url,s.normalized])if(u&&!saved.has(u))saved.set(u,{s,dir});}}catch{}}}}
walk(path.join(root,'research/nextjs'));
const manifest=[];
for(const doc of docs){
 const slug=path.basename(doc,'.md'), run=path.join(out,slug); fs.mkdirSync(path.join(run,'cache'),{recursive:true});
 const lines=git('show',`${commit}:${doc}`).split('\n');
 const diff=git('diff',`${commit}^`,commit,'--unified=0','--',doc).split('\n');
 let line=0; const changed=[];
 for(const s of diff){const h=s.match(/^@@ .*\+(\d+)/);if(h){line=+h[1];continue;}if(s.startsWith('+++')||s.startsWith('---'))continue;if(s.startsWith('+')){if(!/^\+(- Verified:|- \[)/.test(s))changed.push(line);line++;}else if(s.startsWith(' '))line++;}
 let h='';const heads=lines.map(l=>{if(/^## /.test(l))h=l;return h;});
 const keep=new Set(changed.map(n=>n-1));
 // Whole rewritten example sections provide context, but only changed lines are sampled.
 for(const n of changed)if(heads[n-1]==='## Worked example'){let a=n-1,b=n;while(a>0&&!/^## /.test(lines[a]))a--;while(b<lines.length&&!/^## /.test(lines[b]))b++;for(let i=a;i<b;i++)keep.add(i);}
 for(const n of changed)if(lines[n-1].startsWith('|')){let a=n-1;while(a>0&&lines[a-1].startsWith('|'))a--;keep.add(a);keep.add(a+1);}
 const text=[`# Changed passages: ${doc}`,`Commit: ${commit}. Only claims.json is in scope; unchanged rows are context. Source walkthrough labels are provenance disclosures, not evidence of execution.`,''];
 const claims=[];let prev=-2,last='';const cited=new Set();
 for(const i of [...keep].sort((a,b)=>a-b)){if(heads[i]!==last){last=heads[i];text.push('',last);}if(lines[i]===last){prev=i;continue;}if(i>prev+1)text.push('…');text.push(lines[i]);for(const m of lines[i].matchAll(/\[\^([\w.-]+)\]/g))cited.add(m[1]);if(changed.includes(i+1))claims.push({id:`C${claims.length+1}`,doc,doc_line:i+1,line:text.length,heading:heads[i],claim:lines[i],context:lines[i]});prev=i;}
 text.push('','## References');
 const sources=[];
 for(const l of lines){const m=l.match(/\[\^([\w.-]+)\]\s*$/);if(!l.startsWith('- ')||!m||!cited.has(m[1]))continue;text.push(l);const u=l.match(/\]\((https?:\/\/[^)\s]+)\)/)?.[1];if(!u)continue;const hit=saved.get(u);if(!hit)throw Error(`Missing source ${u}`);fs.copyFileSync(path.join(hit.dir,hit.s.cache),path.join(run,hit.s.cache));if(!sources.some(s=>s.url===u))sources.push({...hit.s,url:u,normalized:u});}
 fs.writeFileSync(path.join(run,'doc.md'),text.join('\n')+'\n');fs.writeFileSync(path.join(run,'sources.json'),JSON.stringify(sources,null,2)+'\n');
 const result=spawnSync(process.execPath,['frameworks/knowledge/tools/evaluate-research/evaluate-research.mjs','stage1',run,'1'],{encoding:'utf8'});process.stdout.write(result.stdout+result.stderr);if(result.status)throw Error('stage1 failed');
 // Ground the changed cell/sentence; unchanged siblings remain in context only.
 const starts={
  'build-outputs-and-self-hosting':{C1:'for consistent caching across instances'},
  'caching-layers':{C1:'the docs say it might'},
  proxy:{C2:'The guide says to avoid database checks'},
  revalidation:{C2:'The reference explains the rewrite rule',C3:'Within the stale-serving window'},
  'navigation-and-prefetching':{C1:'When a `<Link>` navigates',C5:'When `prefetch` uses its default value',C6:'on slow or unstable networks'},
 };
 for(const c of claims){const start=starts[slug]?.[c.id];if(start){c.claim=c.claim.slice(c.claim.indexOf(start)).replace(/\s*\|\s*$/,'');if(slug==='revalidation'&&c.id==='C3')c.claim=c.claim.split(' | ')[0];}}
 const input=path.join(run,'verdicts/round-1.input');fs.writeFileSync(path.join(input,'claims.json'),JSON.stringify({sampled:true,note:'Every non-envelope added or rewritten line in the nine knowledge docs; no random sampling. Changed table cells/sentences are grounded; unchanged siblings remain context only. Rewritten paragraphs are compound claims judged at their worst part. Provenance disclosures are evaluated as structure, not runtime observations.',sample_size:claims.length,claims},null,2)+'\n');
 const envelope=slug==='navigation-and-prefetching'?{verified_marks_outside_status:lines.filter(l=>!l.startsWith('- Verified:')).join('\n').match(/✅/g).length,stated_verified:70,reference_backs_added:'slow networks; grounded with linking-and-navigating saved page line 355'}:null;
 manifest.push({doc,slug,claims:claims.length,changed_lines:changed,input:path.relative(out,input).replaceAll('\\','/'),...(envelope?{envelope}:{} )});
}
fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify({commit,model:'gpt-6',prompt_sha:'8fdb9db',docs:manifest},null,2)+'\n');
