# Judge input: Re-judge of commit fe92d939 (Claude), server-functions.md: the Worked example and the probe-14 References entry (HEAD fcb9d8e5)

This file holds excerpts of 1 docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] Server Functions in Next.js 16
Doc D1: `knowledge/nextjs/data-and-caching/server-functions.md` · type: concept · status: verified · applies-to: ["Next.js 16.x (docs at v16.5.2)", "React 19.3"]

## [D1] Worked example
## Worked example
**Recorded run** (`probe-14`, image `kb-probe-next16:16.5.2`: next 16.5.2 with Turbopack, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, Linux `6.18.58.1-microsoft-standard-WSL2`, no network). The JavaScript counterpart of the `completeItem` example in the Server Actions guide ✅[^D1-server-actions]: `app/items/actions.js` (`'use server'`) exports `completeItemUnsafe(item)`, which marks `db[item.id].completed = true` with no session or ownership check, and `completeItem(itemId)`, which reads the session cookie in `auth()` and updates the row only when `item.ownerId === session.user.id`:

```ts
// app/items/actions.ts (conceptual TypeScript form from the guide; probe-14 runs the .js equivalent over /tmp/items-db.json)
'use server'

export async function completeItem(itemId: string) {
  const session = await auth()
  if (!session?.user) return

  const item = await db.item.findFirst({
    where: { id: itemId, ownerId: session.user.id },
  })
  if (!item) return

  await db.item.update({ where: { id: item.id }, data: { completed: true } })
}
```

`/tmp/items-db.json` starts with `i1` (owner `u1`), `i7` (owner `u2`) and `i8` (owner `u2`), all with `completed: false`. A Client Component imports both actions so neither is eliminated; the probe reads the built action IDs from `.next/server/server-reference-manifest.json` and sends four direct `POST /items` requests carrying `Cookie: session=u1` and `Next-Action`, each with the call's argument list as a JSON array in the body:

```text
# command:
node frameworks/knowledge/tools/run-code-harness/run-code-harness.mjs run research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-14 1

# output (probe-14, exit 0, 7.3 s, trimmed):
versions: next 16.5.2, react 19.3.1, react-dom 19.3.1, node v24.22.1
build exit: 0
evilOrigin body: 0:{"a":"$@1","q":"","i":false,"b":"5zLFMBFUYH-YHNezyFCjN"} 1:E{"digest":"2305204540"}
safeForeign body: 0:{"a":"$@1","q":"","i":false,"b":"5zLFMBFUYH-YHNezyFCjN"} 1:{"ok":false,"reason":"forbidden"}
result: evilOrigin status=500 digest=true i7=false; unsafeSameHost status=200 i7=true; safeForeign status=200 reason=forbidden i8=false; safeOwner status=200 i1=true
```

In the `result:` line, `digest=true` means that the response body held an error row with a digest (`E{"digest":"…"}`), and `reason` is the refusal reason in the action's returned object.

The table records what next 16.5.2 did in that run ✅[^probe-14].

| Request (`Cookie: session=u1`) | HTTP status | Outcome in `/tmp/items-db.json` |
|---|---|---|
| `Origin: http://evil.example`, `completeItemUnsafe({ id: 'i7', ownerId: 'u2', completed: false })` (body `[{"id":"i7","ownerId":"u2","completed":false}]`) | `500` (error digest) | `i7.completed` stayed `false` (rejected by the built-in Origin/Host check) |
| `Origin: http://127.0.0.1:3126`, `completeItemUnsafe({ id: 'i7', ownerId: 'u2', completed: false })` (same body) | `200` | `i7.completed` became `true`: with a matching `Origin`, anyone who can POST can mark any item complete ✅[^D1-server-actions] |
| `Origin: http://127.0.0.1:3126`, `completeItem('i8')` (body `["i8"]`) | `200` (`{ ok: false, reason: 'forbidden' }`) | `i8.completed` stayed `false`: ownership check blocked the foreign item |
| `Origin: http://127.0.0.1:3126`, `completeItem('i1')` (body `["i1"]`) | `200` | `i1.completed` became `true`: owner's write succeeded |

## References

### D1: `nextjs/data-and-caching/server-functions.md`
- [Server Actions and Mutations](https://nextjs.org/docs/app/guides/server-actions) — Next.js docs, 2026. Rank 1. Backs: action references, sequential dispatch, the security boundary, input shape, the worked example, deploys. [^D1-server-actions]
- [`research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-14/probes/probe-14.js`](../../../research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-14/probes/probe-14.js) — the `probe-14` block of `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-14/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, image `kb-probe-next16:16.5.2` (next 16.5.2, react 19.3.1, react-dom 19.3.1, Node.js 24.22.1, no network). Its `result:` line, which `expect=` checks whole, carries each request's status and the `completed` flag read back from `/tmp/items-db.json`, whether the cross-origin call's body held an error digest, and the refusal reason of the foreign-item call; the harness result is in `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-14/verdicts/round-1.harness.json`. Backs: Worked example. [^probe-14]
