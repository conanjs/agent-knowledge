# Report: SSE protocol and transport (run A of 2)

The research-orchestrator's final reply of 2026-12-16, saved by the calling session.

- **Result:** PASS on judge round 2; `doc.md` is `status: verified`, `last-verified: 2026-12-16`.
- **Rounds:** round 1 FAIL 4.0 (citations 5, ranks 3, grounding 4, structure 4), 79 of 79 claims checkable. One critical failure: §1 cited MDN for "the connection stays open until `close()`", which the HTML Standard contradicts; patched with 6 warnings. Round 2 PASS 4.5 (5/5/4/4), 80 of 80 checkable: 77 entail, 1 observed (probe), 1 overstates, 1 unsupported (both soft warnings in §6).
- **Warnings left:** §6.2 gives the 15-second comment-line advice without the standard's "legacy proxy servers" condition; §6.5 says "(in practice HTTP/1.x)" citing only the HTML Standard (only MDN backs it); the probe waits only 100 ms to show that no retry follows; §4.3 describes configuration in prose rather than runs.
- **Tokens (agents started):** taxonomy 67,744; ground-truth 80,193; practitioner (CAP 5) 74,611; pitfall 81,480; judge round 1 186,247; judge round 2 178,633. Total 668,908, without the orchestrator's own.
- **Tier B sources (judge's rank):** developers.cloudflare.com (Error 524 page) 1 for Cloudflare's own proxy; bun.com/reference and bun.com/guides 1 for Bun; bugzilla.mozilla.org bug 906896 6.
- **Proposed rules (none added; V decides):** `developers.cloudflare.com/` 1, `bun.com/` 1. None for Bugzilla (many authors).
- **Terms changed in step 2:** "heartbeat" → "comment line used as keep-alive" (no Rank 1 or 3 source says "heartbeat"); "idle timeout" → RFC 9112's "inactive (idle) connection timeout"; added "MAX_STREAMS (QUIC)" for HTTP/3.
- **Conflicts:** one open (§6.1): a DEV article says SSE cannot be relied on through hops you do not control, its reader comments say closing the response after each push works; both Rank 6. Seven settled by rank: MDN's wording against the standard, MDN's "defaults to 100" against RFC 9113, "HTTP requires low connection limits" against RFC 9112, and others.
- **Quotes:** all found (round 1: 11 of 11; round 2: 2 of 2).
- **Left out for want of a source:** compression middleware (gzip) buffering and servers that do not flush; a Google Cloud load balancer; MDN's per-browser compatibility table (did not render in the saved page); the Bun version that added `EventSource`; whether Cloudflare's 125 s timeout applies between bytes of an open stream; Cloudflare's response body buffering (page over the cap); HTTPS as a fix for old proxies (only a reader's question).
- **Not covered:** run B's topics. Deno is only linked.
- **Run notes:** Docker took 15–25 s per container under load, so the harness's 15 s limit timed probes out at random; the two probes were merged into one (`probe-01`, Node.js 24.22.1), which passed in both rounds; 2 stuck containers removed. Stage 1 reports "ledger: FAIL" only because it counts the practitioner sources against the default cap of 4; it passes with `--cap 5`.
