# Changed passages: knowledge/nextjs/data-and-caching/server-functions.md
Commit: bb25b9d3. Only claims.json is in scope; unchanged rows are context. Source walkthrough labels are provenance disclosures, not evidence of execution.


## Worked example
**Source walkthrough, not a recorded run.** The `completeItem` action of the Server Actions guide ✅[^server-actions]. A to-do app lets a user mark their own items complete. The table traces, from the guide's code, what two versions of the function do with the same forged request.

The unsafe version takes the whole item from the client: `completeItemUnsafe(item: Item)` runs `db.item.update({ where: { id: item.id }, data: { completed: true } })` with no session and no ownership check. The safe version:
```ts
// app/items/actions.ts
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
A signed-in user with id `u1` owns item `i1`. Item `i7` belongs to user `u2`. `u1` sends the action's POST by hand, with `i7` as the argument.

| Step | `completeItemUnsafe({ id: 'i7', ... })` | `completeItem('i7')` |
|---|---|---|
| 1. Built-in checks (POST, `Origin` against `Host`) | Pass: the request comes from the user's own browser on the app's host | Pass, for the same reason |
| 2. Who is calling? | Not asked | `auth()` returns the session of `u1` |
| 3. May `u1` act on `i7`? | Not asked | `findFirst({ id: 'i7', ownerId: 'u1' })` finds nothing; the function returns |
| 4. Result | `i7` is marked complete: anyone who can POST here can mark any item complete ✅[^server-actions] | Nothing is written |

Validating the argument with a schema would not have helped the unsafe version: schema validation only checks the shape of the input, and a well-formed `Item` object can still refer to a row the caller does not own. The guide's rule is to send a reference, typically an ID, plus the user's change, and to re-read the rest from a trusted source using the session ✅[^server-actions].


## References
- [Server Actions and Mutations](https://nextjs.org/docs/app/guides/server-actions) — Next.js docs, 2026. Rank 1. Backs: action references, sequential dispatch, the security boundary, input shape, the worked example, deploys. [^server-actions]
