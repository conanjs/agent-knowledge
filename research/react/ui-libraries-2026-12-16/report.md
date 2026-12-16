# Run report: React UI library families

The orchestrator's step 10 report, saved by its caller (a subagent may not write report files).

## Orchestrator's report (2026-12-16)

- **Verdicts** (citation / rank / grounding / structure, overall): round 1 FAIL, 5/5/3/4, 4.25 (one unsupported claim, "runtime CSS-in-JS … in the browser", and 10 overstatements); round 2 FAIL, 5/5/3/4, 4.25 (the `@base-ui/react` package name was not on the cited page); round 3 PASS, 5/5/4/4, 4.5, 72 of 72 claims checkable, four overstate, none unsupported. The doc has 80 ✅ claims, 26 sources (22 Rank 1, 1 Rank 4, 3 Rank 6), no probes.
- **Tokens:** taxonomy 58,633; ground-truth 103,156; practitioner 84,681; pitfall 72,818; judges 189,150, 163,963 and 178,626; 851,027 for these agents (the orchestrator's own share not included).
- **Tier B ranks:** the 22 official docs, changelogs and project blogs Rank 1; the MUI Pigment CSS post Rank 1 for Pigment CSS and Rank 4 for claims about Emotion or zero-runtime CSS-in-JS in general; the Vercel blog post Rank 4.
- **Proposed rules (none added; V decides):** Rank 1 for `ui.shadcn.com/docs/`, `base-ui.com/react/`, `mui.com/material-ui/`, `mantine.dev/`, `tailwindcss.com/docs/`, `react.dev/reference/`, `nextjs.org/docs/`, `react-spectrum.adobe.com/react-aria/`, `www.radix-ui.com/primitives/docs/`.
- **Terms:** "headless" kept next to "unstyled primitives" (Radix says "unstyled"; Base UI and shadcn/ui say "headless"); "copy-in" became "Open Code / code distribution" (shadcn/ui's words); "utility-first" became "utility classes"; "component suite" became "component library" (Material UI's words).
- **Conflicts:** open: passing `next/link` as a component prop (Material UI's docs versus Mantine's), ⚖️ in §6.13. Settled: Emotion "working on support" versus Material UI supported (§6.11). Trade-off, not a conflict: Material UI's move to build-time CSS versus Chakra keeping Emotion (§6.12). Left out: three different Tailwind v4.0 speed-up figures.
- **Quote check:** not found in round 1 claim C27 and round 2 claims C36 and C65; none missing in round 3.
- **Findings left from round 3:** WARN: §4.2 makes the `'use client'` theme file a general setup step, the MUI page gives it under "Custom font". Soft: §6.1 "offers only to overwrite it" is not in discussion #790; §6.3 drops a "can" from Base UI's sentence; §6.8 drops the whole-project migration option; §4.2–4.4 are recipes without run output.
- **Left out for want of a source:** how Tailwind v4 detects class names built at run time; mixing two primitive libraries; bundle figures beyond MUI's Pigment CSS numbers; Ant Design's CSS variables and zero-runtime mode; Chakra UI after v3; whether Pigment CSS is a default in Material UI v9; React Aria's `'use client'` stance and versioning; Base UI's server-safe entry points; Mantine's codemods.
- **Not covered:** confirmed versions of `radix-ui`, React Aria Components, Headless UI, Chakra UI, Ant Design and the `shadcn` CLI (no npm registry page saved).
- **Tool note:** the ledger check passes only with `--cap 6`.

## Caller's checks (2026-12-16)

- `verdicts/round-3.json` final: PASS. Doc `status: verified`, `last-verified: 2026-12-16`.
- Edits after the PASS, made on promotion to `knowledge/`: the round 3 findings above reworded to what their sources say. No judge saw these edits.
