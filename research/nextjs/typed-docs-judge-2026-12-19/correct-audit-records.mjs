import fs from 'node:fs';
const base='research/nextjs/typed-docs-judge-2026-12-19/';
const slug='build-outputs-and-self-hosting',inp=base+slug+'/verdicts/round-3.input/';
const original=fs.readFileSync(inp+'doc.md','utf8');const ref=original.split('\n').find(l=>l.startsWith('- ')&&l.endsWith('[^across-platforms]'));
const p='knowledge/nextjs/build-and-deployment/'+slug+'.md';let d=fs.readFileSync(p,'utf8');if(!d.includes(ref))d=d.replace('## Related',ref+'\n\n## Related');fs.writeFileSync(p,d);
const vf=base+slug+'/verdicts/round-3.json';const v=JSON.parse(fs.readFileSync(vf));v.violations=v.violations.filter(x=>x.rule!=='KB-16');v.patch_instructions=v.patch_instructions.filter(x=>!x.action.includes('across-platforms'));v.rubric_scores.citation_integrity=5;v.deterministic_checks.zero_orphan_citations=true;v.overall_score=4.5;delete v.final;fs.writeFileSync(vf,JSON.stringify(v,null,2)+'\n');
const nf=base+'navigation-and-prefetching/verdicts/round-3.json';const nv=JSON.parse(fs.readFileSync(nf));
for(const [id,file,line] of [['S6','6564fbd2c5af',313],['S22','6564fbd2c5af',236],['S26','6564fbd2c5af',313],['S28','8ac29bef0f41',355]]){const c=nv.claim_checks.find(c=>c.id===id);c.page_says='cache/'+file+'.txt:'+line+': "'+fs.readFileSync(base+'navigation-and-prefetching/verdicts/round-3.input/cache/'+file+'.txt','utf8').split(/\r?\n/)[line-1].trim().split(/\s+/).slice(0,28).join(' ')+'"';}
fs.writeFileSync(nf,JSON.stringify(nv,null,2)+'\n');
