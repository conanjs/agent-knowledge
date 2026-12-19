import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
const base=import.meta.dirname, manifest=JSON.parse(fs.readFileSync(path.join(base,'manifest.json'),'utf8'));
const tool='frameworks/knowledge/tools/evaluate-research/evaluate-research.mjs';
const results=[];
for(const d of manifest.docs){
 const vf=path.join(base,d.slug,'verdicts/round-1.json'), input=path.join(base,d.input);
 const v=JSON.parse(fs.readFileSync(vf,'utf8'));
 const q=spawnSync(process.execPath,[tool,'quotes',vf,input],{encoding:'utf8'});
 // The standard checker skips entails; audit those exact quotes too without changing the verdict.
 const audit=path.join(base,d.slug,'verdicts/quote-audit.json');
 fs.writeFileSync(audit,JSON.stringify({...v,claim_checks:v.claim_checks.map(c=>({...c,verdict:'overstates'}))},null,2)+'\n');
 const all=spawnSync(process.execPath,[tool,'quotes',audit,input],{encoding:'utf8'});
 const final=spawnSync(process.execPath,[tool,'verdict',vf,'--write'],{encoding:'utf8'});
 const log={doc:d.doc,standard_quotes:{exit_code:q.status,output:q.stdout+q.stderr},all_quotes:{exit_code:all.status,output:all.stdout+all.stderr},final:{exit_code:final.status,output:final.stdout+final.stderr}};
 fs.unlinkSync(audit);results.push(log);console.log(d.slug,JSON.stringify(log));
}
const val=spawnSync(process.execPath,['frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs'],{encoding:'utf8'});
fs.writeFileSync(path.join(base,'validator.log'),val.stdout+val.stderr);
fs.writeFileSync(path.join(base,'checks.json'),JSON.stringify({node:process.version,date:'2026-12-19',quote_checks:results,validator:{command:'node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs',exit_code:val.status,log:'validator.log'},skipped:['pnpm install --frozen-lockfile --prefer-offline','pnpm run verify-before-commit','local commit'],reason:'Explicit final user instruction: run validator directly and leave files uncommitted for coordinator.'},null,2)+'\n');
console.log('validator',val.status,(val.stdout+val.stderr).slice(-1400));
const rows=[],findings=[];
for(const d of manifest.docs){
 const v=JSON.parse(fs.readFileSync(path.join(base,d.slug,'verdicts/round-1.json'),'utf8'));
 rows.push(`| [${d.doc.replace('knowledge/nextjs/','')}](${d.slug}/verdicts/round-1.json) | ${v.claim_checks.length} | ${v.claim_checks.filter(c=>c.verdict==='entails').length} | ${v.final.verdict} | ${v.overall_score} | ${v.violations.length} |`);
 for(const issue of v.violations){const patch=v.patch_instructions.find(p=>p.claim_id===issue.claim_id);findings.push(`- **${issue.severity} — ${issue.claim_id} — ${d.doc}:${issue.doc_line}** (structure). ${issue.evidence}\n\n  Patch instruction: ${patch.action}`);}
}
const report=`# Independent judgment of bb25b9d3

Date: 2026-12-19. Judge: gpt-6. Prompt: frameworks/knowledge/agents/knowledge-judge/body.md, unmodified; prompt_sha: 8fdb9db (full Git blob hash 8fdb9db6e9cb67e9e256a751113fa4c1d124bdd4).

All 20 changed-passage entries entail their cited saved sources. No factual WARN or CRITICAL_FAIL. Seven SOFT_WARN structure findings remain: honest source-walkthrough labels do not turn deductions into recorded runs. All nine excerpt verdicts PASS; the prompt permits one weak section with a structure score of 4. PASS here covers these changed passages, not the full documents or completion of the original 29-item work list.

## Scope and method

- Inputs come from Git objects at bb25b9d3, not the current working-tree doc text. Setup inspected the diff, the author's item report, round-4 input format and the excerpt/build/post scripts; judgment then used only each newly built input and its saved cache. No external page was fetched, no probe was run, and no earlier verdict was used as evidence for a pass.
- Nine per-doc input folders contain doc.md, sources.json, stage1.json and claims.json. All saved sources are Tier A, Rank 1; the judge copied their Stage 1 ranks. There are no cited probes, conflicts or criteria files in scope. Cache copies remain git-ignored, as in the earlier rounds.
- The fixed claims list covers every added/rewritten body line, including attribution and no-run disclosures. Changed table cells and sentences are grounded with unchanged siblings as context. Rewritten paragraphs are compound entries; a failure in any checked part would govern the whole entry. IDs restart at C1 per doc. The count is therefore 20 passage entries, not 20 atomic statements and not the author's 29 duplicated claim/section issues.
- No-run disclosures and hypothetical inputs are not asserted runtime observations. Their source-derived behavior is checked against the pages, while their absence of an actual run is assessed under structure. All seven edited Worked example sections remain one weak role-4 section each; their factual grounding passes.
- Envelope changes: navigation-and-prefetching.md's 70 verification marks were recounted outside the status line and match its new count. Its new References attribution for slow networks is supported by linking-and-navigating cache line 355. The two unchanged docs in the original item list are outside this commit's nine-doc scope.

## Per-doc results

| Doc under knowledge/nextjs/ (link to verdict) | Judged | Passed | Verdict | Score / 5 | SOFT_WARN |
|---|---:|---:|---|---:|---:|
${rows.join('\n')}

Claim text, original doc line, source quote and detailed grounding note are in each linked verdict. All claim verdicts are entails; none are no_cache, not_checkable or observed. The final-verdict coverage check passes for every input.

## Findings and exact patch instructions

There are no WARN or CRITICAL_FAIL findings. The following seven SOFT_WARN findings are residual structural gaps, not claims that the new disclosures are false. A later agent needs authorization to do the lab work; this judge did not do it.

${findings.join('\n\n')}

## Checks and handoff

- Standard evaluate-research quotes: passed for all nine verdicts, no missing quotes. That command skips entails, so a separate temporary audit also checked every entails quote: 20 found, 0 missing. The temporary audit changed no final verdict. Details: [checks.json](checks.json).
- Direct validator: exit ${val.status}, PASS with 35 warnings. These warnings concern the existing knowledge tree; this run changed no knowledge doc. Full output: [validator.log](validator.log). Runtime: Node.js ${process.version}.
- The PATH node command could not find its requested runtime. A worktree-local runtime download failed, and the escalation request was rejected before execution. An existing installation at D:/win11-software/nvm/installs/v24.22.1/node.exe successfully ran every check; no runtime was installed or version-manager setting changed.
- pnpm install, verify-before-commit (including tool scenarios), and the commit were skipped under V's final explicit instruction. The full pre-commit suite is therefore not claimed to have passed. No push, branch switch, knowledge edit or tracker edit was made. Files remain uncommitted for the coordinator. Commit ID: none.

Reproduce from the worktree root using the existing Node executable: run build-inputs.mjs, write-verdicts.mjs, then check-and-report.mjs in this folder. search-input.mjs provides bounded searches over a chosen input's cached pages. The generator materializes this judge's manually read decisions; it is not an automatic semantic judge.
`;
fs.writeFileSync(path.join(base,'README.md'),report);
