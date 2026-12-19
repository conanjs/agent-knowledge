import fs from 'node:fs';
const base='research/nextjs/typed-docs-judge-2026-12-19/';
const edits=JSON.parse(fs.readFileSync(base+'patch-round-1-edits.json'));
function edit(rel,from,to){const old=fs.readFileSync(rel,'utf8');if(!old.includes(from))throw Error('missing '+from);fs.writeFileSync(rel,old.replace(from,to));edits.push({rel,from,to});}
const nav='knowledge/nextjs/rendering-and-routing/navigation-and-prefetching.md';
edit(nav,'Next.js scrolls to the top during client-side transitions ✅[^linking]','`Link` keeps the scroll position when the Page is visible; otherwise it scrolls to the first Page element, unless `scroll={false}` disables that behavior ✅[^link]');
let n=fs.readFileSync(nav,'utf8');console.log(n.split('\n').filter(l=>/scroll|top/.test(l)).join('\n'));
const meta='knowledge/nextjs/metadata-and-assets/metadata-api-and-files.md';
edit(meta,'They are server-only because metadata must be resolved on the server before the page component renders, which lets Next.js put it in the initial HTML response ✅[^gm].','For streaming metadata timing, see the open conflict in Edge cases.');
edit(meta,'## Edge cases','## Edge cases\n⚖️ open conflict — The same Rank 1 `generateMetadata` reference says metadata must resolve before the page component renders ✅[^gm], but its Streaming metadata section allows initial UI without waiting for `generateMetadata` to complete ✅[^gm]. These saved passages do not reconcile that unconditional explanation; use the streaming section’s stated conditions rather than assuming every page waits.\n');
const host='knowledge/nextjs/build-and-deployment/build-outputs-and-self-hosting.md';
const h=fs.readFileSync(host,'utf8');const orphan=h.split('\n').find(l=>l.startsWith('- ')&&l.endsWith('[^across-platforms]'));if(orphan)edit(host,orphan+'\n','');
// All changed documents keep counted marks, with this audit's date. No new runtime verification is claimed.
for(const rel of new Set(edits.map(e=>e.rel))){let d=fs.readFileSync(rel,'utf8');d=d.replace(/^last-updated:.*$/m,'last-updated: 2026-12-19');const body=d.split('## Verification status')[0];const count=(body.match(/✅/g)||[]).length;d=d.replace(/Verified: \d+ claims \(✅\)/,'Verified: '+count+' claims (✅)');fs.writeFileSync(rel,d);}
fs.writeFileSync(base+'patch-round-1-edits.json',JSON.stringify(edits,null,2)+'\n');
// Capture every altered factual line, and the adjacent source walkthrough context, for a passage-only re-judge.
const docs=[];
for(const rel of new Set(edits.map(e=>e.rel))){const lines=fs.readFileSync(rel,'utf8').split('\n');const own=edits.filter(e=>e.rel===rel);const items=[];for(let i=0;i<lines.length;i++){const l=lines[i];if(l.includes('✅')&&own.some(e=>e.to&&e.to.split('\n').some(t=>t&&l.includes(t))))items.push({from:l,at:i+1});}if(items.length)docs.push({rel,r1group:'per-doc-round-3',items});}
fs.writeFileSync(base+'round-4-spec.json',JSON.stringify({topic:'nextjs',group:'r4-patched',round:4,docs},null,2)+'\n');
