import fs from 'node:fs';
const b='research/nextjs/typed-docs-judge-2026-12-19/';const inv=JSON.parse(fs.readFileSync(b+'round-3-inventory.json'));
// Correct quote display to use the cited passage, with the narrowing evidence retained in the note.
const nf=b+'navigation-and-prefetching/verdicts/round-3.json',nv=JSON.parse(fs.readFileSync(nf));
for(const [id,file,line] of [['S6','8ac29bef0f41',238],['S22','8ac29bef0f41',296],['S26','8ac29bef0f41',238],['S28','f13b7501daa8',736]]){const c=nv.claim_checks.find(c=>c.id===id);const s=fs.readFileSync(b+'navigation-and-prefetching/verdicts/round-3.input/cache/'+file+'.txt','utf8').split(/\r?\n/)[line-1];c.page_says='"'+s.split(/\s+/).slice(0,26).join(' ')+'"';c.note+=' Evidence: cache/'+file+'.txt:'+line+'. Narrowing evidence also checked in Link:236/313 and Linking:355.';}
fs.writeFileSync(nf,JSON.stringify(nv,null,2)+'\n');
const r4=JSON.parse(fs.readFileSync(b+'r4-patched/verdicts/round-4.json'));
const countUpdates=[];for(const x of inv){let d=fs.readFileSync(x.doc,'utf8');const body=d.split('## Verification status')[0],n=(body.match(/✅/g)||[]).length;const updated=d.replace(/^last-updated:.*$/m,'last-updated: 2026-12-19').replace(/Verified: \d+ claims \(✅\)/,'Verified: '+n+' claims (✅)');if(d!==updated)countUpdates.push(x.doc);fs.writeFileSync(x.doc,updated);}
const passed=v=>v.claim_checks.filter(c=>['entails','observed'].includes(c.verdict)).length;
let judged=0,pass=0,body='';for(const x of inv){const slug=x.doc.split('/').at(-1).replace('.md','');const v=JSON.parse(fs.readFileSync(b+slug+'/verdicts/round-3.json'));const patched=r4.claim_checks.filter(c=>JSON.parse(fs.readFileSync(b+'r4-patched/verdicts/round-4.input/claims.json')).claims.find(a=>a.id===c.id)?.doc.replaceAll('\\','/')===x.doc);judged+=v.claim_checks.length;pass+=passed(v);const findings=v.violations.map(a=>a.severity+': '+a.evidence).join('<br>')||'none';body+='| `'+x.doc.replace('knowledge/nextjs/','')+'` | '+passed(v)+' / '+v.claim_checks.length+' | '+(patched.length?patched.length+' / '+patched.length:'—')+' | '+findings.replaceAll('|','\\|')+' |\n';}
const introduction=fs.readFileSync(b+'README.md','utf8').split('## 2026-12-19: Codex')[0];
fs.writeFileSync(b+'README.md',introduction+`## 2026-12-19: Codex exhaustive remainder and patch audit

Judge: gpt-6; prompt hash 8fdb9db. All 22 Next.js docs have round-3 verdicts, written before knowledge edits: **${pass} / ${judged} claims passed** (entails or observed). A document PASS may still contain WARNs. The per-doc inputs, claim decisions and final processing are retained under each slug. No React docs or tracker files were edited; no commits, branch switches, pushes or pull requests.

### Method and evidence

The original analyze.mjs added-claim predicate (coverage below 0.6 and its local-only exclusions) was applied, then round-1 and r2-patched claims were subtracted by normalized text (whitespace collapsed, joined Dn- citation prefixes removed). Changed claim text was conservatively retained. The 586 remaining candidates are recorded in round-3-inventory.json and round-3-pools/. Original build.mjs with --pool-from built one-doc inputs, sample size equal to the remaining pool, seed 20261219. The original groups were split by document to keep the source reading manageable. Judging read only each INPUT, searched saved pages around matching passages and read probe code and harness results. No existing A/B pages were re-fetched.

Round 4 contains only the changed passages, built with excerpt.mjs and round-4-spec.json. All **27 / 27** claims pass, with no WARN or CRITICAL_FAIL. One patch round was used for each of the 13 substantively changed docs; no round 5 was necessary. Original rounds 1 and 2 remain unchanged; their counts are in the React run README. post.mjs ran quotes and verdict --write for rounds 3 and 4. Quote checking covers non-entails claims, not independent entailment verification. A false orphan-source finding for across-platforms was corrected after the validator showed its use in the Problem section; the source was restored, and the verdict corrected. Navigation quote display was also corrected to the exact cited saved passages.

### Per-doc results

Cells show passed / judged. Round 5: none. Findings below are the original round-3 findings, before the fixes.

| Doc under knowledge/nextjs/ | Round 3 | Round 4 | Round-3 findings |
|---|---:|---:|---|
${body}
### Fixes

Narrowed multi-instance deployment requirements and dependency tracing; qualified the build-ID exception; changed Proxy recommendations to the source's modal verbs; scoped memoization to identical fetches; made the migration codemod optional; qualified image optimization and basePath; qualified default prefetching and scrolling, and removed the guarantee that prefetch finishes before a click; distinguished revalidatePath forms and the stale-serving window; added the Dockerfile citation and removed an unsupported expected 404; removed the claim that a codemod is necessary for the upgrade. The Metadata API's conflicting Rank 1 timing passages are retained under Edge cases as an explicit ⚖️ open conflict. patch-round-1-edits.json records the exact replacements. Each doc's last-updated is 2026-12-19 and Verification status marks were counted; last-verified still records the original source/runtime verification date. No new runtime results are claimed.

### Task B: T-y3dtyh, Next.js share

Read d40100f7 and the earlier README's Fixed after round 2 section. r3-patch-round-2-audit uses task-b-spec.json and the original excerpt.mjs. All **7 / 7** claims pass: learning-path 3/3; caching-and-revalidation-reference 1/1; navigation-and-prefetching 2/2; internationalize-routes 1/1 observed on the passing Node.js 24.22.1 harness. No further changes to those patches were needed. The React share belongs to the other worktree; do not close the whole tracker item from this result alone.

### Task C: client-function app finding

Saved both cited external pages with fetch-source.mjs in ../app-findings-judge-2026-12-19/; both returned HTTP 200. The judge INPUT includes React's tagged source, use-client reference, the lab code and all four raw output files, plus the local app report. The rule and quoted error are supported: **2 / 5 entails; 3 not_checkable**, no WARN or CRITICAL_FAIL. Final verdict **INCONCLUSIVE**, 40% checkable (70% required): the judge explicitly excludes local artifacts other than passing harness probes from grounding, even though these raw logs show the static build failure, clean dynamic build and request-time 500. No harness run was invented and the lab was not rerun. The row remains a scoped local finding; no doc fix was required by this audit.

### Review, checks and remaining limits

Applied plugin/skills/review-knowledge-doc/SKILL.md to the changed docs: source scope and modal verbs, citation/rank rules, section purpose, context and copy-paste fit, standalone wording, schema and counted marks, and unit-by-unit removal review. The only removed factual core sentence was moved into the explicit Metadata API conflict; other changes narrow or cite claims. No unrelated prose was removed. Structure SOFT_WARNs on source walkthroughs without executed output remain explicitly reported above; this saved-page audit did not create lab runs. Existing updateTag and validation-message conflicts remain open.

Direct validator: **PASS, 35 warnings**, round-4-validation.txt. git diff --check passes. Per V's follow-up, pnpm install, verify-before-commit, tool scenarios and live URL checks were skipped; the coordinator runs the full suite. No root node_modules exists. Cache pages stay git-ignored, so preserve the worktree cache for reproducing the judge inputs. Exact token count and active elapsed time are unavailable because the run resumed across network interruptions. No Task A/B claim audit remains; Task C's local-evidence checkability limit and the structure SOFT_WARNs remain as stated. TRACKER.md and TRACKER.done.md were deliberately not changed.
`);
fs.writeFileSync(b+'review-knowledge-doc.md',`# Review, 2026-12-19\n\nSource: plugin/skills/review-knowledge-doc/SKILL.md. User overrides: saved evidence only; direct validator instead of pnpm/full suite.\n\n${inv.map(x=>'- `'+x.doc+'`: round-3 source audit complete; '+(r4.claim_checks.some(c=>JSON.parse(fs.readFileSync(b+'r4-patched/verdicts/round-4.input/claims.json')).claims.find(a=>a.id===c.id)?.doc.replaceAll('\\','/')===x.doc)?'substantive changed passages re-judged round 4;':'no substantive patch required;')+' mark count and audit date checked.').join('\n')}\n\nResidual structure findings and local-evidence limits: see README and original verdicts. No fresh behavior claim was added without saved evidence.\n`);
console.log({judged,passed:pass,round4:r4.claim_checks.length,countUpdates});
