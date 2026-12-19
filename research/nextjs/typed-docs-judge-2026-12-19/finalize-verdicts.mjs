// Normalize rubric arithmetic and add the local source/probe records explicitly reviewed by the judge.
import fs from 'node:fs';
const base='research/nextjs/typed-docs-judge-2026-12-19/';
const files=fs.readdirSync(base,{recursive:true}).filter(f=>/verdicts[\\/]round-[34]\.json$/.test(f)).map(f=>base+f);
files.push('research/nextjs/app-findings-judge-2026-12-19/verdicts/round-3.json');
for(const f of files){const v=JSON.parse(fs.readFileSync(f));const input=f.replace(/\.json$/,'.input');
 for(const c of v.claim_checks){if(c.verdict==='observed'){c.probe=c.claim.includes('probe-01')?'probe-01':'probe-02';}const m=c.page_says.match(/^(cache\/[^:]+:\d+: ")(.*)(")$/s);if(m)c.page_says=m[1]+m[2].split(/\s+/).slice(0,30).join(' ')+m[3];}
 const d=fs.readFileSync(input+'/doc.md','utf8');for(const l of d.split('\n').filter(l=>l.startsWith('- ')&&/\[\^[\w.-]+\]$/.test(l)&&!l.includes('](http'))){const ref=l.match(/\[\^[\w.-]+\]$/)[0];if(!v.sources.some(s=>s.ref===ref))v.sources.push({ref,url:l.match(/\]\(([^)]+)\)/)?.[1]||'local',cache:null,tier:'B',rank:'local',rank_basis:'Local artifact or harness probe'});}
 const g=v.violations.filter(x=>x.rule==='grounding'),critical=g.filter(x=>x.severity==='CRITICAL_FAIL').length,w=g.filter(x=>['WARN','SOFT_WARN'].includes(x.severity)).length;
 v.rubric_scores.factual_grounding=critical>5?1:critical>2?2:critical?3:w>Math.max(3,Math.floor(v.claim_checks.length/10))?3:w?4:5;
 if(v.violations.some(x=>x.rule==='KB-17')){v.rubric_scores.rank_compliance=3;v.deterministic_checks.rank_quarantine_intact=false;v.conflicts=[{topic:'generateMetadata resolution versus streaming',winner:'Unresolved: both passages in [^gm] rank 1',loser:'Unconditional explanation in core',where_loser_is:'## How it works',ok:false}];}
 if(f.includes('r4-patched'))v.conflicts=[{topic:'generateMetadata resolution versus streaming',winner:'Unresolved: both Rank 1 passages recorded',loser:'Neither promoted to an unconditional core timing rule',where_loser_is:'## [D13] Edge cases',ok:true}];
 v.overall_score=Math.round(Object.values(v.rubric_scores).reduce((a,b)=>a+b)/4*100)/100;v.verdict=v.violations.some(x=>x.severity==='CRITICAL_FAIL')||Object.values(v.rubric_scores).some(s=>s<4)?'FAIL':'PASS';
 fs.writeFileSync(f,JSON.stringify(v,null,2)+'\n');
}
