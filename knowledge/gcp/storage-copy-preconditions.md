---
schema: knowledge-doc/v1
type: concept
topic: gcp
status: verified
applies-to: ["Cloud Storage JSON API objects.rewrite", "@google-cloud/storage 5.20.5 on Node.js 24.22.1, checked 2026-12-01"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [gcs, copy, rewrite, preconditions, generation, overwrite, sdk]
---

# Cloud Storage copy preconditions and destination protection

## Summary
**TL;DR:** A copy to an existing object name can replace its live contents. For
create-only writes, the Cloud Storage JSON API expects `ifGenerationMatch=0`
as a query parameter, not as arbitrary JSON in the metadata body ✅[^1][^2].
The tested `File.copy` call in Node.js SDK 5.20.5 put its supplied
`preconditionOpts` in the body and did not protect the destination ✅[^3][^4].
**Use this when:** copying uploads into final object keys, comparing a client
library's options with its actual HTTP request, or testing safe retries.

## Problem

An application may intend "copy only if the destination does not exist" while
its library sends an ordinary replacement request. A successful response then
confirms a copy happened, not that the intended guard was applied. A prior
existence check is not equivalent to a request precondition: another writer
can create the destination between the check and the write ✅[^1].

## Mental model

An object key is like a labeled shelf slot. A normal copy places the source
contents in that slot, replacing what is currently there. A create-only
precondition tells the storage server, inside the same request: "place this only if that
slot has no live object." Moving that instruction into an unrelated part of
the request does not activate the guard.

For example, the intended request uses a URL query parameter:

```http
POST /storage/v1/b/example-bucket/o/source.txt/rewriteTo/b/example-bucket/o/final.txt?ifGenerationMatch=0
Content-Type: application/json

{}
```

In the tested SDK call, the query was empty and the body instead contained:

```json
{
  "preconditionOpts": {
    "ifGenerationMatch": 0
  }
}
```

The second request did not enforce create-only behavior in the live test;
the JSON property is not the documented rewrite query parameter ✅[^2][^4].
This is not a claim that the server stores that unknown property as custom
object metadata.

## How it works

1. **The application** calls a client-library method with an options object.
   The installed library must translate those options into the API's actual
   request fields. In 5.20.5, `CopyOptions` declares `preconditionOpts`, so
   the tested `File.copy(destination, {preconditionOpts: {ifGenerationMatch:
   0}})` compiles, but `copy` never reads it: it copies `token` into the
   `rewriteToken` query parameter (leaving it in the body as well), moves
   `userProject`, `predefinedAcl` (as `destinationPredefinedAcl`) and
   `destinationKmsKeyName` into the query, and sends every remaining option,
   including `preconditionOpts`, as the JSON body ✅[^3][^4].
2. **The JSON API** interprets `ifGenerationMatch` in the query.
   Zero is a special value: proceed only if no live destination object exists.
   If a live destination exists, reject with HTTP 412 Precondition Failed
   rather than replacing it ✅[^1][^2].
3. **A guarded wrapper**, application code that bypasses `File.copy`, calls
   the same server-side rewrite endpoint through the bucket's authenticated
   `request` method, which the 5.20.5 source marks `@private` ✅[^9], with
   `qs: {ifGenerationMatch: 0}`. On an incomplete rewrite it sends the latest
   `rewriteToken` until `done` is true; any repeated fields must match the
   first request ✅[^2].
4. **The caller** treats errors as errors. A 412 can mean a conflicting or
   already-completed destination; it is not automatically proof the existing
   object has the expected contents. The guarded-copy test checked both bytes
   and generation after rejection ✅[^4].

## Worked example

On 2026-12-01, SDK 5.20.5 was tested against one development bucket with
Object Versioning and a soft-delete policy enabled: first from two application
workloads with their mounted service-account credentials, then from a local
machine with Application Default Credentials. Every copy stayed inside that
bucket and used small text objects without customer-managed or
customer-supplied encryption keys ✅[^4]. Tests used fresh UUID-scoped keys
and owned text only; no credentials were printed or copied out of workloads.

The local run created two source objects: one containing `FIRST CONTENT`,
one containing `SECOND CONTENT`. Results:

| Action | Result |
|---|---|
| Guarded copy of first source to a new destination | Destination contained FIRST CONTENT |
| Guarded copy of second source to that same destination | 412; FIRST CONTENT and generation unchanged |
| Built-in copy of first, then second source to another destination, both with the option above | Both succeeded; SECOND CONTENT became live and generation changed |
| Two simultaneous guarded copies to a third new destination | Exactly one success and one 412 |
| Guarded copy from an absent source | 404 propagated |

Each workload ran the sequence twice and the local machine once, with one
pair of simultaneous guarded copies per run; every pair gave one success and
one 412 ✅[^4]. That is five observations, not a guarantee: Cloud Storage
allows one write per second to the same object name and may return
throttling errors above that rate, so concurrent writers should handle
throttling as well as 412 ✅[^6].

These are observed results for the stated version and call pattern, not an
assumption from mocks ✅[^4]. All owned live/noncurrent versions were removed
by exact name and generation; bucket soft-delete retention still applied
after cleanup ✅[^4][^5].

## Edge cases

| Case | What happens | Why |
|---|---|---|
| Destination has only noncurrent versions | Create-only can still succeed | Zero checks absence of a **live** object, not absence of all history ✅[^1] |
| Versioning enabled | Replacing a live key can preserve its old generation as noncurrent, while readers of the live key see the new data | Versioning preserves history; it does not prevent replacement ✅[^5] |
| Delete without a generation, versioning enabled | The live object becomes noncurrent instead of disappearing from all history | Versioning keeps the replaced or deleted generation; in a bucket with soft delete, deleting that noncurrent generation later soft-deletes it ✅[^5] |
| Multi-request rewrite | Continue with the returned `rewriteToken` until `done` is true, within one week of its creation (an expired token fails with 410); other fields may be omitted, but any that are sent must match the first request | Required by the rewrite contract; live small same-bucket tests did not force continuation, so continuation handling was unit-tested ✅[^2][^4] |
| Source content changes under the same key | A destination precondition does not pin the source generation | Source-generation selectors/preconditions are separate API parameters ✅[^2] |
| Newer or different SDK | From 6.4.0, `File.copy` moves `preconditionOpts.ifGenerationMatch` into the rewrite query; 6.3.0 and earlier, including 5.20.5, send it in the body | Read in the SDK source and changelog, not live-tested here; the live finding above covers 5.20.5, so test the exact version you install ✅[^3][^7] |
| Wrapper versus working built-in | No inherent speed benefit from the wrapper | Both use server-side rewrite in this comparison; the difference is enforcing the guard ✅[^2][^3] |
| Copy latency at attachment scale | 50 parallel `File.copy` calls of 2 MiB each took 0.15–0.17 s per run (3 runs); a single cold call took about 0.58 s; every call returned `done: true` on the first request | Same-bucket, same-location, same-storage-class rewrite completes server-side without moving bytes through the client, so latency is per request round trip, not per megabyte; upload of the same 100 MiB took 41 s from the same machine. From a workload in the bucket region, the same 50 copies took 83–222 ms and the upload 2.4 s ✅[^10] |

## Takeaways

- Inspect the actual request, not just the options passed to a mocked SDK.
- Use a destination generation precondition instead of check-then-copy.
- Test two different contents at the same destination key and verify both bytes
  and generation after a rejected overwrite.
- Prefer a correctly functioning built-in when an independently tested SDK
  version supports the required contract; by its source, `File.copy` sends
  `ifGenerationMatch` in the query from 6.4.0 ✅[^7].
- Keep credentials out of source code; prefer Application Default Credentials
  from an attached service account over service-account key files, which
  Google advises replacing with a more secure alternative whenever possible ✅[^8].

## Verification status
- Verified: 24 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References

- [Cloud Storage request preconditions](https://docs.cloud.google.com/storage/docs/request-preconditions) — Google Cloud, living, checked 2026-12-02. Backs: JSON API query parameter, preconditions preventing race conditions between independent writers, zero's special meaning (including names with only noncurrent versions) and 412. [^1]
- [Cloud Storage objects.rewrite](https://docs.cloud.google.com/storage/docs/json_api/v1/objects/rewrite) — Google Cloud, living, checked 2026-12-02. Backs: request URL/query/body, destination versus source preconditions, server-side copy, continuation contract and the one-week `rewriteToken` lifetime (410 after expiry). [^2]
- [Node.js Storage v5.20.5 File implementation](https://github.com/googleapis/nodejs-storage/blob/v5.20.5/src/file.ts) — Google APIs source, v5.20.5, checked against installed `build/src/file.js` and, on 2026-12-02, against the published npm build of 5.20.5. Backs: `CopyOptions` declaring `preconditionOpts`, and options-to-query/body translation in `File.copy`. [^3]
- Live verification, 2026-12-01, Node.js 24.22.1 / Storage SDK 5.20.5, one development bucket with Object Versioning and a soft-delete policy enabled, same-bucket copies of small text objects without customer-managed or customer-supplied keys. A probe script ran twice from each of two application workloads (their mounted service-account credentials) and once from a local machine (Application Default Credentials). Each run tested encoded object keys, copied content, unchanged generation on a guarded 412, the unguarded built-in overwrite (with two distinct text contents in the local run), one pair of simultaneous create-only copies, a missing source and exact-generation cleanup. An offline interception captured the built-in request before authentication, with an empty query and `preconditionOpts` in the body. Bucket, identity and run identifiers are omitted. [^4]
- [Cloud Storage object versioning](https://docs.cloud.google.com/storage/docs/object-versioning) — Google Cloud, living, checked 2026-12-02. Backs: live/noncurrent generations, replacement, generation-specific deletion and soft delete. [^5]
- [Cloud Storage quotas and limits](https://docs.cloud.google.com/storage/quotas) — Google Cloud, living, checked 2026-12-02. Backs: maximum rate of one write per second to the same object name, and possible throttling errors above it. [^6]
- [Node.js Storage v6.4.0 File implementation](https://github.com/googleapis/nodejs-storage/blob/v6.4.0/src/file.ts) and [v6.4.0 changelog](https://github.com/googleapis/nodejs-storage/blob/v6.4.0/CHANGELOG.md) — Google APIs source, v6.4.0 (released 2022-08-10), checked 2026-12-02 together with v6.3.0, whose `copy` has no such step. Backs: from 6.4.0, `File.copy` sets `query.ifGenerationMatch` from `preconditionOpts.ifGenerationMatch` and removes `preconditionOpts` from the body ("add functionality for passing preconditions at the function level"). [^7]
- [Best practices for managing service account keys](https://docs.cloud.google.com/iam/docs/best-practices-for-managing-service-account-keys) — Google Cloud, living, checked 2026-12-02. Backs: choose a more secure alternative to service account keys whenever possible. [^8]
- [Node.js Storage v5.20.5 Bucket implementation](https://github.com/googleapis/nodejs-storage/blob/v5.20.5/src/bucket.ts) — Google APIs source, v5.20.5, checked 2026-12-02. Backs: `Bucket.request` is documented `@private` and adds `userProject` to the query. [^9]
- Live benchmark, 2026-12-02, Node.js 24.22.1 / Storage SDK 5.20.5, from a local machine in Vietnam with Application Default Credentials against one development bucket (ASIA-SOUTHEAST1, STANDARD, versioned). 50 random 2 MiB objects uploaded in parallel, then copied 3 times with `Promise.allSettled` over `File.copy` (the application pattern); all 150 copies matched source size and MD5; a separate single copy reported `done: true` and `totalBytesRewritten` equal to `objectSize`. Timings include laptop-to-region network latency. The same benchmark, passed over stdin to an application pod in the bucket region (GKE asia-southeast1, the application's own key file), uploaded 50 x 2 MiB in 2.44 s, copied 50 files in 222, 116 and 83 ms, matched all 150 copies by size and MD5, and deleted all 200 objects afterwards. Bucket and run identifiers are omitted. [^10]

## Related

- [gke-lens-setup.md](gke-lens-setup.md) — cluster access for investigating a workload's storage configuration
