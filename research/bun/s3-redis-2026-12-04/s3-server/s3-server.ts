// T-140 lab, 2026-12-04: Bun 1.4.5 S3Client against SeaweedFS 4.56 (`weed mini`, S3 gateway s3w-weed:8333).
// The keys are lab labels from s3-config.json, not credentials. Signatures and dates in URLs are masked.
// Modes: smoke | main | put-presign (writes .urls.tmp for run.sh's curl calls) | put-check.
import { S3Client } from "bun";

const EP = "http://s3w-weed:8333";
const KEYS = { accessKeyId: "lab-key-id", secretAccessKey: "lab-secret-not-real" };
const MiB = 1024 * 1024;
const log = (...a: unknown[]) => console.log(...a);
const mask = (u: string) => u.replace(/X-Amz-Signature=[0-9a-f]{64}/g, "X-Amz-Signature=<64 hex>")
  .replace(/X-Amz-Date=\d{8}T\d{6}Z/g, "X-Amz-Date=<now>").replace(/\/\d{8}\//g, "/<date>/").replace(/%2F\d{8}%2F/g, "%2F<date>%2F");
const q = (u: string, k: string) => new URL(u).searchParams.get(k);
const err = (label: string, e: any) =>
  log(`${label}: threw ${e?.constructor?.name}/${e?.name} code=${e?.code} message=${JSON.stringify(e?.message)}`);
const attempt = async (label: string, fn: () => Promise<unknown>) => {
  try { log(`${label}: ${fmt(await fn())}`); } catch (e) { err(label, e); }
};
const fmt = (v: unknown) => typeof v === "string" ? JSON.stringify(v) : JSON.stringify(v, (_k, x) => x instanceof Date ? `Date(${x.toISOString()})` : x);
const sv = async (p: Promise<any>) => { const s = await p; return { etag: s.etag, lastModified: s.lastModified, size: s.size, type: s.type, ctor: s?.constructor?.name }; };
const sha = (b: ArrayBuffer | Uint8Array) => new Bun.CryptoHasher("sha256").update(b).digest("hex").slice(0, 16);
const pattern = (n: number) => { const b = new Uint8Array(n); for (let i = 0; i < n; i++) b[i] = (i * 7 + (i >> 20)) % 251; return b; };

const mode = process.argv[2] ?? "main";
log(`bun ${Bun.version} (${Bun.revision.slice(0, 9)}) mode=${mode}`);
const s3 = new S3Client({ ...KEYS, bucket: "lab-bucket", endpoint: EP }); // no region: signs for "auto" (O1 of the offline run)

if (mode === "smoke") {
  log(`write → ${await s3.write("smoke.txt", "smoke ok")}; text → ${JSON.stringify(await s3.file("smoke.txt").text())}`);
  process.exit(0);
}

if (mode === "put-presign") {
  const lines = [
    `put=${s3.presign("p/put.txt", { method: "PUT", expiresIn: 600 })}`,
    `get=${s3.presign("p/put.txt", { expiresIn: 600 })}`,
    `put1s=${s3.presign("p/expired.txt", { method: "PUT", expiresIn: 1 })}`,
  ];
  await Bun.write("/lab/s3-server/.urls.tmp", lines.join("\n") + "\n");
  for (const l of lines) log(mask(l));
  process.exit(0);
}

if (mode === "put-check") {
  await attempt("p/put.txt text()", () => s3.file("p/put.txt").text());
  await attempt("p/put.txt stat()", () => sv(s3.file("p/put.txt").stat()));
  await attempt("p/expired.txt exists()", () => s3.file("p/expired.txt").exists());
  process.exit(0);
}

log("\n== S1 write and reads ==");
log(`s3.write("t/hello.txt", string) → ${await s3.write("t/hello.txt", "Hello SeaweedFS")}`);
log(`file("t/data.json").write(json, { type }) → ${await s3.file("t/data.json").write(JSON.stringify({ a: 1, b: [1, 2] }), { type: "application/json" })}`);
log(`Bun.write(s3file, string) → ${await Bun.write(s3.file("t/bunwrite.txt"), "via Bun.write")}`);
const hello = s3.file("t/hello.txt");
log(`text() → ${JSON.stringify(await hello.text())}`);
log(`json() → ${JSON.stringify(await s3.file("t/data.json").json())}`);
const ab = await hello.arrayBuffer();
log(`arrayBuffer() → ${ab.constructor.name} byteLength=${ab.byteLength}; bytes() → ${(await hello.bytes()).constructor.name}`);
log(`slice(0, 5).text() → ${JSON.stringify(await hello.slice(0, 5).text())}`);
log(`slice(6).text() → ${JSON.stringify(await hello.slice(6).text())}`);
log(`slice(6, 9).text() → ${JSON.stringify(await hello.slice(6, 9).text())}`);
await attempt("slice(-4).text()", () => hello.slice(-4).text());
log(`Bun.write read back → ${JSON.stringify(await s3.file("t/bunwrite.txt").text())}`);
log(`write overwrites: write("t/hello.txt", "v2") → ${await hello.write("v2")}, text() → ${JSON.stringify(await hello.text())}`);
await hello.write("Hello SeaweedFS");
const odd = "t/sp ace/ü+ö.txt";
log(`key ${JSON.stringify(odd)}: write → ${await s3.write(odd, "odd key")}, text() → ${JSON.stringify(await s3.file(odd).text())}`);
const st = s3.file("t/stream.txt"); await st.write("abc".repeat(1000));
let chunks = 0, total = 0; for await (const c of st.stream()) { chunks++; total += c.byteLength; }
log(`stream() of 3000 bytes → ${chunks} chunk(s), ${total} bytes`);

log("\n== S2 exists, size, stat, delete ==");
log(`exists(t/hello.txt) → ${await s3.exists("t/hello.txt")}; file().exists() → ${await hello.exists()}; exists(t/nope.txt) → ${await s3.exists("t/nope.txt")}`);
log(`size(t/hello.txt) → ${await s3.size("t/hello.txt")}; file().size → ${hello.size}`);
await attempt("stat(t/hello.txt)", () => sv(hello.stat()));
await attempt("stat(t/data.json)", () => sv(s3.stat("t/data.json")));
await attempt("stat(t/bunwrite.txt)", () => sv(s3.stat("t/bunwrite.txt")));
log(`delete(t/bunwrite.txt) → ${fmt(await s3.delete("t/bunwrite.txt"))}; exists after → ${await s3.exists("t/bunwrite.txt")}`);
log(`file().unlink() → ${fmt(await s3.file(odd).unlink())}; exists after → ${await s3.exists(odd)}`);
await attempt("delete(t/never-existed.txt)", () => s3.delete("t/never-existed.txt"));

log("\n== S3 list, prefix and pagination ==");
for (let i = 0; i < 7; i++) await s3.write(`l/k${String(i).padStart(2, "0")}`, `v${i}`);
await s3.write("l/sub/deep.txt", "deep"); await s3.write("m/other.txt", "other");
const page = (r: any) => `keyCount=${r.keyCount} maxKeys=${r.maxKeys} isTruncated=${r.isTruncated} keys=${JSON.stringify((r.contents ?? []).map((c: any) => c.key))} next=${r.nextContinuationToken === undefined ? "undefined" : JSON.stringify(r.nextContinuationToken)} startAfter=${r.startAfter} continuationToken=${r.continuationToken === undefined ? "undefined" : "set"} commonPrefixes=${JSON.stringify(r.commonPrefixes)}`;
log(`list({ prefix: "l/" }) → ${page(await s3.list({ prefix: "l/" }))}`);
const first = await s3.list({ prefix: "l/", maxKeys: 3 });
log(`first entry fields: ${JSON.stringify(first.contents?.[0])}`);
let token: string | undefined, n = 0, seen: string[] = [];
do {
  const r: any = await s3.list({ prefix: "l/", maxKeys: 3, ...(token ? { continuationToken: token } : {}) });
  n++; seen.push(...(r.contents ?? []).map((c: any) => c.key));
  log(`continuationToken page ${n} → ${page(r)}`);
  token = r.isTruncated ? r.nextContinuationToken : undefined;
  if (r.isTruncated && !token) { log("isTruncated but no nextContinuationToken: stop"); break; }
} while (token && n < 10);
log(`continuationToken: pages=${n} keys=${seen.length} unique=${new Set(seen).size}`);
let after: string | undefined; n = 0; seen = [];
while (n < 10) {
  const r: any = await s3.list({ prefix: "l/", maxKeys: 3, ...(after ? { startAfter: after } : {}) });
  n++; const ks = (r.contents ?? []).map((c: any) => c.key); seen.push(...ks);
  log(`startAfter page ${n} → ${page(r)}`);
  if (!r.isTruncated) break; after = ks.at(-1);
}
log(`startAfter: pages=${n} keys=${seen.length} unique=${new Set(seen).size}`);
log(`list({ delimiter: "/" }) → ${page(await s3.list({ delimiter: "/" }))}`);
log(`list({ prefix: "l/", delimiter: "/" }) → ${page(await s3.list({ prefix: "l/", delimiter: "/" }))}`);
const owner: any = await s3.list({ prefix: "m/", fetchOwner: true });
log(`list({ prefix: "m/", fetchOwner: true }) → owner=${JSON.stringify(owner.contents?.[0]?.owner)}`);
const all: any = await s3.list();
log(`list() with no options → keyCount=${all.keyCount} name=${all.name} isTruncated=${all.isTruncated}`);
await attempt("list({ maxKeys: 0 })", async () => page(await s3.list({ prefix: "l/", maxKeys: 0 })));

log("\n== S4 multipart uploads ==");
const big = pattern(12 * MiB);
const bigSha = sha(big);
log(`source: ${big.byteLength} bytes sha256=${bigSha}…`);
const report = async (key: string) => {
  const s = await s3.stat(key); const back = await s3.file(key).bytes();
  return `size=${s.size} etag=${s.etag} readBack=${back.byteLength} sameSha=${sha(back) === bigSha}`;
};
{
  const w = s3.file("mp/writer-5x2.bin").writer({ partSize: 5 * MiB, queueSize: 2 });
  for (let off = 0; off < big.byteLength; off += MiB) w.write(big.subarray(off, off + MiB));
  log(`writer({ partSize: 5 MiB, queueSize: 2 }), 12 × 1 MiB writes, end() → ${await w.end()}; ${await report("mp/writer-5x2.bin")}`);
}
{
  const w = s3.file("mp/writer-default.bin").writer();
  for (let off = 0; off < big.byteLength; off += MiB) w.write(big.subarray(off, off + MiB));
  log(`writer() defaults, end() → ${await w.end()}; ${await report("mp/writer-default.bin")}`);
}
log(`s3.write(key, 12 MiB Uint8Array) → ${await s3.write("mp/single-write.bin", big)}; ${await report("mp/single-write.bin")}`);
{
  const w = s3.file("mp/writer-small.bin").writer({ partSize: 5 * MiB });
  w.write(big.subarray(0, MiB));
  const r = await w.end(); const s = await s3.stat("mp/writer-small.bin");
  log(`writer() with 1 MiB total, end() → ${r}; size=${s.size} etag=${s.etag}`);
}
await attempt("writer({ partSize: 1 MiB }) 12 MiB", async () => {
  const w = s3.file("mp/part-1mib.bin").writer({ partSize: MiB });
  for (let off = 0; off < big.byteLength; off += MiB) w.write(big.subarray(off, off + MiB));
  return `end() → ${await w.end()}; ${await report("mp/part-1mib.bin")}`;
});
await attempt("s3.write(key, 12 MiB, { partSize: 6 MiB, queueSize: 1 })", async () =>
  `${await s3.write("mp/write-6mib.bin", big, { partSize: 6 * MiB, queueSize: 1 })}; ${await report("mp/write-6mib.bin")}`);
await attempt("writer({ queueSize: 300 })", async () => { const w = s3.file("mp/q300.bin").writer({ queueSize: 300 }); w.write("x"); return await w.end(); });
await attempt("writer({ partSize: 6000 MiB })", async () => { const w = s3.file("mp/p6000.bin").writer({ partSize: 6000 * MiB }); w.write("x"); return await w.end(); });

log("\n== S6 presigned GET and the 302 ==");
const server = Bun.serve({ port: 0, fetch: () => new Response(s3.file("t/hello.txt")) });
const base = `http://127.0.0.1:${server.port}/`;
const manual = await fetch(base, { redirect: "manual" });
log(`fetch(server, { redirect: "manual" }) → status=${manual.status} location=${mask(manual.headers.get("location") ?? "none")}`);
const followed = await fetch(base);
log(`fetch(server) default redirect → status=${followed.status} redirected=${followed.redirected} url host=${new URL(followed.url).host} content-type=${followed.headers.get("content-type")} body=${JSON.stringify(await followed.text())}`);
server.stop(true);
const pres = s3.presign("t/hello.txt");
const pg = await fetch(pres);
log(`fetch(presign("t/hello.txt")) → status=${pg.status} body=${JSON.stringify(await pg.text())}`);
const pm = await fetch(s3.presign("t/nope.txt"));
log(`fetch(presign("t/nope.txt")) → status=${pm.status} body=${JSON.stringify((await pm.text()).replace(/\s+/g, " ").slice(0, 300))}`);
const ph = await fetch(s3.presign("t/hello.txt", { method: "HEAD" }), { method: "HEAD" });
log(`HEAD with presign({ method: "HEAD" }) → status=${ph.status} content-length=${ph.headers.get("content-length")}`);
const pd = await fetch(s3.presign("t/delete-me.txt", { method: "DELETE" }), { method: "DELETE" });
await s3.write("t/delete-me2.txt", "x");
const pd2 = await fetch(s3.presign("t/delete-me2.txt", { method: "DELETE" }), { method: "DELETE" });
log(`DELETE with presign({ method: "DELETE" }) → missing key status=${pd.status}; existing key status=${pd2.status}, exists after → ${await s3.exists("t/delete-me2.txt")}`);
await attempt("presign({ method: \"POST\" })", async () => mask(s3.presign("t/post.txt", { method: "POST" as any })));

log("\n== S7 s3:// URLs in fetch and Bun.file ==");
const s3opt = { ...KEYS, endpoint: EP };
await attempt("fetch(\"s3://lab-bucket/t/hello.txt\", { s3 })", async () => { const r = await fetch("s3://lab-bucket/t/hello.txt", { s3: s3opt } as any); return `status=${r.status} ok=${r.ok} body=${JSON.stringify(await r.text())}`; });
await attempt("fetch(s3://…, { s3, headers: { range: \"bytes=0-4\" } })", async () => { const r = await fetch("s3://lab-bucket/t/hello.txt", { s3: s3opt, headers: { range: "bytes=0-4" } } as any); return `status=${r.status} body=${JSON.stringify(await r.text())}`; });
await attempt("fetch(\"s3://lab-bucket/t/nope.txt\", { s3 })", async () => { const r = await fetch("s3://lab-bucket/t/nope.txt", { s3: s3opt } as any); return `status=${r.status} ok=${r.ok} body=${JSON.stringify((await r.text()).slice(0, 200))}`; });
await attempt("fetch(\"s3://lab-bucket/t/hello.txt\") with no s3 option and no S3_* env", async () => { const r = await fetch("s3://lab-bucket/t/hello.txt"); return `status=${r.status} body=${JSON.stringify(await r.text())}`; });
await attempt("Bun.file(\"s3://lab-bucket/t/hello.txt\", { ...keys, endpoint }).text()", () => Bun.file("s3://lab-bucket/t/hello.txt", s3opt as any).text());
await attempt("fetch(\"s3://lab-bucket/t/fetch-put.txt\", { method: \"PUT\", body, s3 })", async () => { const r = await fetch("s3://lab-bucket/t/fetch-put.txt", { method: "PUT", body: "put via fetch", s3: s3opt } as any); return `status=${r.status}; exists after → ${await s3.exists("t/fetch-put.txt")}`; });

log("\n== S8 region and endpoint ==");
for (const region of [undefined, "us-east-1", "eu-west-1", "xx-fake-9"]) {
  const c = new S3Client({ ...KEYS, bucket: "lab-bucket", endpoint: EP, ...(region ? { region } : {}) });
  const cred = q(c.presign("t/hello.txt"), "X-Amz-Credential")!.replace(/\/\d{8}\//, "/<date>/");
  await attempt(`region=${region ?? "(none)"} credential=${cred} text()`, () => c.file("t/hello.txt").text());
}
await attempt("endpoint with trailing slash \"http://s3w-weed:8333/\" text()", () => new S3Client({ ...KEYS, bucket: "lab-bucket", endpoint: EP + "/" }).file("t/hello.txt").text());
await attempt("endpoint without scheme \"s3w-weed:8333\" text()", () => new S3Client({ ...KEYS, bucket: "lab-bucket", endpoint: "s3w-weed:8333" }).file("t/hello.txt").text());
{
  const vh = new S3Client({ ...KEYS, endpoint: "http://lab-bucket.s3w-weed:8333", virtualHostedStyle: true });
  log(`virtualHostedStyle presign → host=${new URL(vh.presign("t/hello.txt")).host} path=${new URL(vh.presign("t/hello.txt")).pathname}`);
  await attempt("virtualHostedStyle endpoint http://lab-bucket.s3w-weed:8333 text()", () => vh.file("t/hello.txt").text());
}

log("\n== S9 errors ==");
const nope = s3.file("t/nope.txt");
await attempt("missing key text()", () => nope.text());
await attempt("missing key json()", () => nope.json());
await attempt("missing key bytes()", () => nope.bytes());
await attempt("missing key stat()", () => nope.stat());
await attempt("missing key size()", () => s3.size("t/nope.txt"));
await attempt("missing key slice(0, 5).text()", () => nope.slice(0, 5).text());
try { await nope.text(); } catch (e: any) {
  log(`S3Error shape: instanceof Error=${e instanceof Error} own keys=${JSON.stringify(Object.getOwnPropertyNames(e))} path=${e.path} stack starts=${JSON.stringify(String(e.stack).split("\n")[0])}`);
}
const badSecret = new S3Client({ accessKeyId: "lab-key-id", secretAccessKey: "wrong-secret", bucket: "lab-bucket", endpoint: EP });
await attempt("wrong secret text()", () => badSecret.file("t/hello.txt").text());
await attempt("wrong secret write()", () => badSecret.write("t/x.txt", "x"));
await attempt("wrong secret exists()", () => badSecret.exists("t/hello.txt"));
await attempt("wrong secret list()", async () => page(await badSecret.list()));
await attempt("wrong secret stat()", () => sv(badSecret.stat("t/hello.txt")));
await attempt("wrong secret size()", () => badSecret.size("t/hello.txt"));
await attempt("wrong secret delete()", () => badSecret.delete("t/hello.txt"));
const unknownKey = new S3Client({ accessKeyId: "no-such-key-id", secretAccessKey: "whatever", bucket: "lab-bucket", endpoint: EP });
await attempt("unknown access key text()", () => unknownKey.file("t/hello.txt").text());
await attempt("unknown access key write()", () => unknownKey.write("t/x.txt", "x"));
await attempt("unknown access key exists()", () => unknownKey.exists("t/hello.txt"));
await attempt("unknown access key stat()", () => sv(unknownKey.stat("t/hello.txt")));
const reader = new S3Client({ accessKeyId: "lab-reader-id", secretAccessKey: "lab-reader-secret-not-real", bucket: "lab-bucket", endpoint: EP });
await attempt("read-only identity text()", () => reader.file("t/hello.txt").text());
await attempt("read-only identity write()", () => reader.write("t/ro.txt", "x"));
await attempt("read-only identity delete()", () => reader.delete("t/hello.txt"));
const noBucket = new S3Client({ ...KEYS, bucket: "no-such-bucket", endpoint: EP });
await attempt("missing bucket text()", () => noBucket.file("k.txt").text());
await attempt("missing bucket list()", async () => page(await noBucket.list()));
await attempt("missing bucket exists()", () => noBucket.exists("k.txt"));
const readerNoBucket = new S3Client({ accessKeyId: "lab-reader-id", secretAccessKey: "lab-reader-secret-not-real", bucket: "never-made", endpoint: EP });
await attempt("read-only identity write to a missing bucket", () => readerNoBucket.write("k.txt", "x"));
await attempt("admin identity write to a missing bucket", () => new S3Client({ ...KEYS, bucket: "auto-made", endpoint: EP }).write("k.txt", "x"));
await attempt("admin identity text() back from that bucket", () => new S3Client({ ...KEYS, bucket: "auto-made", endpoint: EP }).file("k.txt").text());

// S10: the HTTP requests Bun sends, seen by a local Bun.serve that stands in for the store (not SeaweedFS).
// It answers just enough for each call to finish; only the request lines matter here.
log("\n== S10 requests Bun sends (capture server on 127.0.0.1, not SeaweedFS) ==");
let reqs: string[] = [];
const cap = Bun.serve({
  port: 0, maxRequestBodySize: 64 * MiB,
  async fetch(req) {
    const u = new URL(req.url);
    const body = await req.arrayBuffer();
    const qs = [...u.searchParams.keys()].filter((k) => !k.startsWith("X-Amz-"))
      .map((k) => (u.searchParams.get(k) ? `${k}=${u.searchParams.get(k)}` : k)).join("&");
    reqs.push(`${req.method} ${decodeURIComponent(u.pathname)}${qs ? "?" + qs : ""} range=${req.headers.get("range")} body=${body.byteLength} content-type=${req.headers.get("content-type")}`);
    const xml = (s: string) => new Response(`<?xml version="1.0" encoding="UTF-8"?>${s}`, { headers: { "content-type": "application/xml" } });
    if (req.method === "POST" && u.searchParams.has("uploads")) return xml("<InitiateMultipartUploadResult><Bucket>cap-bucket</Bucket><Key>k</Key><UploadId>u1</UploadId></InitiateMultipartUploadResult>");
    if (req.method === "POST") return xml("<CompleteMultipartUploadResult><ETag>\"done\"</ETag></CompleteMultipartUploadResult>");
    if (req.method === "PUT") return new Response(null, { headers: { etag: `"e${reqs.length}"` } });
    if (req.method === "DELETE") return new Response(null, { status: 204 });
    if (req.method === "HEAD") return new Response(null, { headers: { etag: "\"h\"", "last-modified": new Date(0).toUTCString() } });
    if (u.searchParams.has("list-type")) return xml("<ListBucketResult><Name>cap-bucket</Name><KeyCount>0</KeyCount><MaxKeys>3</MaxKeys><IsTruncated>false</IsTruncated></ListBucketResult>");
    return new Response("xxxxx");
  },
});
const capC = new S3Client({ ...KEYS, bucket: "cap-bucket", endpoint: `http://127.0.0.1:${cap.port}` });
const capture = async (label: string, fn: () => Promise<unknown>) => {
  reqs = [];
  let out: string;
  try { out = fmt(await fn()); } catch (e: any) { out = `threw ${e?.name} code=${e?.code}`; }
  log(`${label} → ${out}`);
  for (const r of reqs) log(`    ${r}`);
};
await capture("file(k).text()", () => capC.file("k").text());
await capture("slice(0, 5).text()", () => capC.file("k").slice(0, 5).text());
await capture("slice(6).text()", () => capC.file("k").slice(6).text());
await capture("slice(6, 9).text()", () => capC.file("k").slice(6, 9).text());
await capture("slice(-4).text()", () => capC.file("k").slice(-4).text());
await capture("exists(k)", () => capC.exists("k"));
await capture("stat(k)", () => sv(capC.stat("k")));
await capture("size(k)", () => capC.size("k"));
await capture("delete(k)", () => capC.delete("k"));
await capture("list({ prefix, maxKeys, continuationToken, delimiter, fetchOwner })", async () => page(await capC.list({ prefix: "l/", maxKeys: 3, continuationToken: "tok", delimiter: "/", fetchOwner: true })));
await capture("list({ startAfter })", async () => page(await capC.list({ startAfter: "l/k02" })));
await capture("write(k, \"x\", { type: \"text/csv\" })", () => capC.write("k.csv", "x", { type: "text/csv" }));
await capture("write(k.json, string) with no type", () => capC.write("k.json", "{}"));
await capture("write(k, 12 MiB Uint8Array)", () => capC.write("big.bin", big));
await capture("write(k, 12 MiB Blob)", () => capC.write("big-blob.bin", new Blob([big])));
await capture("writer({ partSize: 5 MiB, queueSize: 2 }) 12 × 1 MiB", async () => {
  const w = capC.file("big-writer.bin").writer({ partSize: 5 * MiB, queueSize: 2 });
  for (let off = 0; off < big.byteLength; off += MiB) w.write(big.subarray(off, off + MiB));
  return await w.end();
});
await capture("writer() 1 MiB", async () => { const w = capC.file("small-writer.bin").writer(); w.write(big.subarray(0, MiB)); return await w.end(); });
await capture("fetch(\"s3://cap-bucket/k\", { s3, headers: { range: \"bytes=0-4\" } })", async () => (await fetch("s3://cap-bucket/k", { s3: { ...KEYS, endpoint: `http://127.0.0.1:${cap.port}` }, headers: { range: "bytes=0-4" } } as any)).status);
cap.stop(true);
log("done");
