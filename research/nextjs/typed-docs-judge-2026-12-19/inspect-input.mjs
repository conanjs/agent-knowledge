// Usage: node inspect-input.mjs <INPUT> [claim ids...]
// Read-only evidence search. Scores lexical hits to locate candidate passages;
// the judge must read them and decide, never infer entailment from the score.
import fs from 'node:fs';
import path from 'node:path';
const [input,...ids]=process.argv.slice(2);
const read=f=>fs.readFileSync(path.join(input,f),'utf8');
const doc=read('doc.md');
const stage=JSON.parse(read('stage1.json'));
const claims=JSON.parse(read('claims.json')).claims;
console.log('HEADINGS',doc.match(/^## .*/gm));
console.log('SOURCES',stage.sources.map(s=>`${s.labels.join(',')} ${s.rank} ${s.cache}`).join('; '));
for(const c of claims.filter(c=>!ids.length||ids.includes(c.id))){
 console.log(`\n${c.id} ${c.heading}\nCLAIM: ${c.claim}`);
 const labels=[...c.claim.matchAll(/\[\^[\w.-]+\]/g)].map(x=>x[0]);
 const words=[...new Set((c.context.toLowerCase().match(/[a-z][a-z0-9_/-]{3,}/g)||[]).filter(w=>!['that','this','with','from','when','only','they','have','does','then','than','into','each','which','without','before','after','next','docs','such','same','both','used'].includes(w)))];
 for(const s of stage.sources.filter(s=>s.labels.some(l=>labels.includes(l)))){
  if(!s.cache){console.log(s.url,'NO CACHE');continue;}
  const lines=read(s.cache).split('\n');
  const hits=lines.map((l,i)=>({i,n:words.filter(w=>l.toLowerCase().includes(w)).length})).filter(x=>x.n>=2 && x.i>4).sort((a,b)=>b.n-a.n).slice(0,3).sort((a,b)=>a.i-b.i);
  console.log(s.labels.join(','),s.cache);
  const keep=new Set();for(const h of hits)for(let i=Math.max(0,h.i-1);i<=Math.min(lines.length-1,h.i+2);i++)keep.add(i);
  console.log([...keep].sort((a,b)=>a-b).map(i=>`${i+1}: ${lines[i]}`).join('\n'));
 }
}
