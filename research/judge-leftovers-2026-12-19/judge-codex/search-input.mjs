// Search only a judge input. Usage: node search-input.mjs <slug> <pattern> [context=2]
import fs from 'node:fs';
import path from 'node:path';
const [slug,pattern,ctx='2']=process.argv.slice(2), base=path.join(import.meta.dirname,slug,'verdicts/round-1.input');
for(const s of JSON.parse(fs.readFileSync(path.join(base,'stage1.json'),'utf8')).sources){
 const lines=fs.readFileSync(path.join(base,s.cache),'utf8').split('\n'), keep=new Set();
 for(let i=0;i<lines.length;i++)if(new RegExp(pattern,'i').test(lines[i]))for(let j=Math.max(0,i-Number(ctx));j<=Math.min(lines.length-1,i+Number(ctx));j++)keep.add(j);
 console.log(`${s.labels.join(',')} ${s.cache} ${s.url}`);
 let prev=-2;for(const i of [...keep].sort((a,b)=>a-b)){if(i>prev+1)console.log('…');console.log(`${i+1}: ${lines[i]}`);prev=i;}
}
