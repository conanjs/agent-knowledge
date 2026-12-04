// T-200 L12 B2 and B3, 2026-12-04: Bun 1.4.5 S3Client against SeaweedFS 4.56 (weed mini, t200-l12-weed:8333).
// The keys are lab labels from ../s3-server/s3-config.json, not credentials. Signatures and dates in URLs are masked.
// Modes: smoke | b2 | b3-presign (writes .urls.tmp for run.sh's curl calls) | b3-check.
import { S3Client } from "bun";

const EP = "http://t200-l12-weed:8333";
const KEYS = { accessKeyId: "lab-key-id", secretAccessKey: "lab-secret-not-real" };
const log = (...a: unknown[]) => console.log(...a);
const mask = (u: string) => u.replace(/X-Amz-Signature=[0-9a-f]{64}/g, "X-Amz-Signature=<64 hex>")
  .replace(/X-Amz-Date=\d{8}T\d{6}Z/g, "X-Amz-Date=<now>").replace(/%2F\d{8}%2F/g, "%2F<date>%2F");
const q = (u: string, k: string) => new URL(u).searchParams.get(k);
const fmt = (v: unknown) => typeof v === "string" ? JSON.stringify(v) : v instanceof Uint8Array ? `Uint8Array[${[...v].join(",")}]` : JSON.stringify(v);
const attempt = async (label: string, fn: () => Promise<unknown>) => {
  try { log(`${label}: ${fmt(await fn())}`); }
  catch (e: any) { log(`${label}: threw ${e?.constructor?.name}/${e?.name} code=${e?.code} message=${JSON.stringify(e?.message)}`); }
};

const mode = process.argv[2] ?? "b2";
log(`bun ${Bun.version} (${Bun.revision.slice(0, 9)}) mode=${mode}`);
const s3 = new S3Client({ ...KEYS, bucket: "lab-bucket", endpoint: EP }); // no region: signs for "auto", as the original run

if (mode === "smoke") {
  log(`write → ${await s3.write("t200/smoke.txt", "smoke ok")}; text → ${JSON.stringify(await s3.file("t200/smoke.txt").text())}`);
  process.exit(0);
}

if (mode === "b2") {
  log("\n== B2 stat() first, then slice with positive offsets ==");
  const f = s3.file("t200/hello.txt");
  log(`write("t200/hello.txt", "Hello SeaweedFS") → ${await f.write("Hello SeaweedFS")}`);
  log(`file().size before any call → ${f.size}`);
  const st = await f.stat();
  log(`stat() → size=${st.size} etag=${st.etag} type=${st.type}`);
  await attempt(`slice(size - 4) = slice(${st.size - 4}).text()`, () => f.slice(st.size - 4).text());
  await attempt(`slice(size - 4, size) = slice(${st.size - 4}, ${st.size}).text()`, () => f.slice(st.size - 4, st.size).text());
  await attempt(`file().size after stat() (same S3File)`, async () => String(f.size));
  const n = await s3.size("t200/hello.txt");
  await attempt(`s3.size() = ${n}, then slice(${n - 4}).text()`, () => f.slice(n - 4).text());
  await attempt("control: slice(-4).text()", () => f.slice(-4).text());

  log("\n== B2 binary object: last 4 bytes ==");
  const bin = new Uint8Array(1000); for (let i = 0; i < bin.length; i++) bin[i] = (i * 7) % 251;
  const b = s3.file("t200/bin.dat");
  log(`write 1000 bytes → ${await b.write(bin)}; expected last 4 → ${fmt(bin.subarray(996))}`);
  const bs = await b.stat();
  log(`stat() → size=${bs.size}`);
  await attempt(`slice(${bs.size - 4}).bytes()`, () => b.slice(bs.size - 4).bytes());
  await attempt(`slice(${bs.size - 4}, ${bs.size}).bytes()`, () => b.slice(bs.size - 4, bs.size).bytes());
  log("done");
  process.exit(0);
}

if (mode === "b3-presign") {
  // Three URLs for the same key in one go, so X-Amz-Date is (normally) the same second and the signatures compare.
  const key = "t200/post.txt";
  const post = s3.presign(key, { method: "POST" as any, expiresIn: 600 });
  const get = s3.presign(key, { expiresIn: 600 });
  const put = s3.presign(key, { method: "PUT", expiresIn: 600 });
  await Bun.write("/lab/t200-rerun/.urls.tmp", `post=${post}\nget=${get}\nput=${put}\n`);
  log(`post=${mask(post)}`);
  log(`get=${mask(get)}`);
  log(`put=${mask(put)}`);
  const sig = (u: string) => q(u, "X-Amz-Signature");
  log(`same X-Amz-Date for all three: ${q(post, "X-Amz-Date") === q(get, "X-Amz-Date") && q(get, "X-Amz-Date") === q(put, "X-Amz-Date")}`);
  log(`POST signature equals GET signature: ${sig(post) === sig(get)}; equals PUT signature: ${sig(post) === sig(put)}; GET equals PUT: ${sig(get) === sig(put)}`);
  process.exit(0);
}

if (mode === "b3-check") {
  await attempt("exists(t200/post.txt)", () => s3.exists("t200/post.txt"));
  await attempt("file(t200/post.txt).text()", () => s3.file("t200/post.txt").text());
  await attempt("list({ prefix: \"t200/\" }) keys", async () => ((await s3.list({ prefix: "t200/" })).contents ?? []).map((c: any) => c.key));
  process.exit(0);
}

log(`unknown mode ${mode}`);
process.exit(2);
