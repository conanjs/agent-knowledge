// Materialize the judge's decisions after reading the input excerpts and saved passages.
import fs from 'node:fs';
import path from 'node:path';
const base=import.meta.dirname, read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
// [short exact quote, grounding note]; all line numbers refer to the saved input cache.
const decisions={
 'build-outputs-and-self-hosting':[
 ['that stores data in external storage.','self-hosting:171 requires the common key; :185-187 explicitly prescribes remote cache plus an external-storage handler. deploying:213-215 supports Docker/Kubernetes and feature support; output:49,55 supports standalone dependencies and asset copying. The edited clause reports the guide’s instruction, rather than guaranteeing cross-instance tag coordination.'],
 ],
 'caching-layers':[
 ["Very rarely, for compliance requirements or when you can't refactor your code",'use-cache:207,470 says might need private caching under exactly these conditions. caching:357,695,750 supports direct request reads, prefetch inclusion, and browser-only result storage. No stronger recommendation is introduced.'],
 ],
 'proxy':[
 ['Proxy will be invoked for **every route in your project**.','proxy-ref:132-136 supplies the matcher rules; :242-255 gives ordering and same-route Server Function POST handling. These support deriving the five hypothetical outcomes. The no-run label is a disclosure, not a claimed observation.'],
 ['it should not be your only line of defense in protecting your data.','auth:879-883 gives optimistic cookie reads, static-route protection, and the instruction to avoid database checks for performance. :934 supplies the second clause verbatim; :1016 reiterates static-route protection. The edited costs keep the source’s instruction and should modal.'],
 ],
 'revalidation':[
 ['The page reflects the change on a later read.','The shop and getProducts/products names are hypothetical inputs, not an asserted execution. server-actions:331-375 supports the own-write/background-refresh distinction. revalidate-tag:291-299,404-406 supports stale delivery and expire:0; cachelife supplies the lifetime mechanism; migrating:523 limits updateTag to Server Actions. The new label correctly identifies a deduction, not an observation.'],
 ['Cache entries are tagged based on which route file renders them.','revalidate-path:36-39 distinguishes literal URL paths without type and route-file paths with type; :74-101 explains rewrite destinations and file tags; :105 explicitly requires route groups when type is passed. The rewrite-specific attribution avoids presenting the literal path form as a filesystem path.'],
 ['A one year window, long enough that requests are always served stale content while the revalidation runs.','revalidate-tag:291-295 explicitly gives the one-year max window and blocking past it; server-actions:375,453,459 gives the later-read behavior and absence of immediate re-render. The claim retains the stale-serving window qualifier.'],
 ],
 'server-functions':[
 ['A well-formed Item object can still refer to a row the caller does not own.','server-actions:419-444 contains both completeItemUnsafe and completeItem, including session-derived identity, ownership lookup, early return and update. The forged u1/i7 request is a hypothetical input used to trace that code, not a measurement.'],
 ],
 'images-and-fonts':[
 ['A hero image with preload for LCP optimization, a responsive gallery with correct sizes prop','academy-img:176-184 lists the checks; :203-211 and :235-257 contains the allowlist, host, formats, hero/gallery values. These support the new source attribution; the disclosure does not claim execution.'],
 ['Gallery images show correct responsive loading: resize browser and verify smaller images fetched on mobile viewports','academy-img:178-184 lists all three checks, including preload markup and image/webp or image/avif from /_next/image. The section’s lead-in supplies its academy-img citation; this row has no separate verified mark. No observed result is asserted.'],
 ['In the example above, Inter will be applied globally, and any <h1> tags will be styled with Roboto Mono.','font:591-628 contains both variables, html classes and CSS declarations; :630 explicitly states the result, unlike the separate className example at :580. academy-font:239-254 explicitly covers Tailwind 4, @theme inline and font-sans custom font wiring. Both cited pages were searched, including later occurrences.'],
 ],
 'metadata-api-and-files':[
 ["All openGraph fields from app/layout.js are inherited in app/about/page.js because app/about/page.js doesn't set openGraph metadata.",'The route is a hypothetical setup. gm:1798-1825 derives title replacement and inherited Open Graph fields; og:23-26,170-225 supplies page-image precedence and generated metadata; icons provides the separate generated-icon illustration. These support the new attribution to reference-derived results. No rendered output is claimed.'],
 ],
 'navigation-and-prefetching':[
 ['Next.js will scroll to the top of the first Page element.','linking:288-292 supports keeping layouts/UI and swapping the page/loading state. link:236-240,862-864 supports visible-Page scroll preservation, the top of the first Page element, and scroll=false. Later DOM-node details refine element selection without contradicting this wording.'],
 ['**Prefetching is only enabled in production**.','The route names, layout and production build are hypothetical premises explicitly disclosed as a source walkthrough. link:302-313 and linking:238,252-278 support default prefetching with Partial Prefetching disabled; linking:288-294 and layouts describe keeping shared layout state. This is not an assertion that a production build was actually run.'],
 ['On refresh, Next.js will render a `default.js` for `@analytics`.','parallel:30-68 supplies the two slots and layout; :82-96 gives exactly the settings example and refresh fallback; :124-125 repeats the soft/hard navigation rules. The example uses the reference’s required default.js setup, not a claim that missing fallback files work.'],
 ['you can fix this with CSS scroll-padding-top.','linking:296 explicitly offers this fix for content behind sticky/fixed headers. The edit changes the imperative to the source’s can wording.'],
 ['Dynamic Route: prefetching is skipped, or the route is partially prefetched if loading.tsx is present.','linking:236-240 explicitly states that dynamic-route prefetch is skipped unless loading.tsx supplies partial prefetching; link:306-313 distinguishes the default behavior from Partial Prefetching’s changed default. The added Link citation supports precisely the retained Partial Prefetching-disabled qualifier. Unchanged gains in the neighboring cell are context only.'],
 ['On slow or unstable networks, prefetching may not finish before the user clicks a link.','caching:689-699,736 supports URL-dependent content, ready after prefetch, and one server invocation per prefetchable link. linking:355 explicitly supplies the new slow/unstable-network qualification. Both cited pages were searched, and the claim uses can/may rather than a completion guarantee.'],
 ],
 'rendering-modes-and-streaming':[
 ['const theme = (await cookies()).get(\'theme\')?.value || \'light\'','caching:416-476 contains the BlogPosts/use cache/fetch and UserPreferences code and explicitly describes the shell and cookie-dependent streaming. The changed lead-in accurately calls this a restatement, not a run.'],
 ['Only SlugHeading streams in at request time.','caching:629-675 contains the exact shop layout and both versions, states the not-provided-by-generateStaticParams condition at :644, and explicitly lists Sidebar, children and the fallback as static-shell content at :675. The paragraph is a walkthrough of that example, not a universal claim about layouts with arbitrary children.'],
 ],
};
const structure={proxy:['C1',58,'the five matcher requests'],revalidation:['C1',73,'the own-write and webhook scenarios'],'server-functions':['C1',68,'the forged ownership request'],'images-and-fonts':['C1',76,'the gallery checks and font example'],'metadata-api-and-files':['C1',74,'the /about metadata output'],'navigation-and-prefetching':['C2',81,'the production navigation and parallel-slot examples'],'rendering-modes-and-streaming':['C1',78,'the blog shell and params streaming examples']};
for(const [slug,ds] of Object.entries(decisions)){
 const input=path.join(base,slug,'verdicts/round-1.input'), sample=read(path.join(input,'claims.json')), stage=read(path.join(input,'stage1.json'));
 if(sample.claims.length!==ds.length)throw Error(`Count mismatch ${slug}`);
 const role=h=>h==='## How it works'?3:h==='## Worked example'?4:6;
 const sections=[...new Set(fs.readFileSync(path.join(input,'doc.md'),'utf8').split('\n').filter(l=>/^## /.test(l)))];
 const checks=sample.claims.map((c,i)=>({id:c.id,section:c.heading,role:role(c.heading),claim:c.claim,source:[...new Set([...c.claim.matchAll(/\[\^([\w.-]+)\]/g)].map(m=>m[0]))].join(' ') || ({'images-and-fonts':'[^academy-img]','metadata-api-and-files':'[^gm] [^og] [^icons]','navigation-and-prefetching':'[^link] [^linking] [^layouts]',revalidation:'[^server-actions] [^revalidate-tag] [^cachelife] [^migrating]'})[slug],verdict:'entails',severity:'none',page_says:ds[i][0],note:ds[i][1],doc_line:c.doc_line}));
 const st=structure[slug];
 const action=st?`Keep the source-walkthrough disclosure at ${sample.claims[0].doc}:${st[1]}. To satisfy role 4's real-run requirement, add a separately recorded run of ${st[2]} with runtime version, actual inputs and actual outputs; cite the run and retain the existing official-page citations for the rules. Do not relabel the current deductions as observed results.`:null;
 const scores={citation_integrity:5,rank_compliance:5,factual_grounding:5,diataxis_rigor:st?4:5};
 const v={verdict:'PASS',overall_score:st?4.75:5,judge:{model:'gpt-6',prompt_sha:'8fdb9db',scope:'all'},section_map:sections.map(heading=>({heading,role:heading==='## References'?'Envelope':role(heading)})),sources:stage.sources.flatMap(s=>s.labels.map(ref=>({ref,url:s.url,cache:s.cache,tier:s.tier,rank:s.rank,rank_basis:`tier A: ${s.rule}`}))),deterministic_checks:{checked_by:'judge',sections_present:true,zero_orphan_citations:true,rank_quarantine_intact:true,core_claims_cited:true},rubric_scores:scores,coverage:{sampled:true,claims_roles_1_5:checks.filter(c=>c.role!==6).length,checked_roles_1_5:checks.filter(c=>c.role!==6).length,claims_role_6:checks.filter(c=>c.role===6).length,checked_role_6:checks.filter(c=>c.role===6).length,no_cache:0,not_checkable:0},claim_checks:checks,conflicts:[],criteria_checks:[],violations:st?[{severity:'SOFT_WARN',section:'## Worked example',rule:'structure',claim_id:st[0],doc_line:st[1],evidence:'The rewritten section explicitly says it is a source walkthrough, not a recorded run. This is honest attribution, but step 7 requires role 4 to hold real runs with inputs and outputs; the disclosure alone does not meet that requirement.'}]:[],patch_instructions:st?[{section:'## Worked example',claim_id:st[0],action}]:[]};
 fs.writeFileSync(path.join(base,slug,'verdicts/round-1.json'),JSON.stringify(v,null,2)+'\n');
}
