// T-140 lab, 2026-12-04, Bun 1.4.5 in oven/bun:1.4.5. The S3 cases that need no server: MinIO could not be
// pulled (see README), so nothing here talks to an S3 server. Signatures are masked; the keys are labels, not secrets.
import { S3Client } from "bun";

const mask = (u: string) => u.replace(/X-Amz-Signature=[0-9a-f]{64}/, "X-Amz-Signature=<64 hex>")
  .replace(/X-Amz-Date=\d{8}T\d{6}Z/, "X-Amz-Date=<now>");
const q = (u: string, k: string) => new URL(u).searchParams.get(k);
const err = (label: string, e: any) => console.log(`${label}: ${e?.name} code=${e?.code} message=${JSON.stringify(e?.message)}`);
const mode = process.argv[2] ?? "main";
console.log(`bun ${Bun.version} (${Bun.revision.slice(0, 9)}) mode=${mode}`);

if (mode === "env") {
  // Credentials from the environment only (S3_* and/or AWS_*), read by Bun.s3 at start-up.
  const u = Bun.s3.presign("env/key.txt");
  console.log(`env: host=${new URL(u).host} X-Amz-Credential=${q(u, "X-Amz-Credential")}`);
  process.env.S3_ACCESS_KEY_ID = "set-at-runtime";
  const u2 = Bun.s3.presign("env/key.txt");
  console.log(`env after process.env.S3_ACCESS_KEY_ID="set-at-runtime": X-Amz-Credential=${q(u2, "X-Amz-Credential")}`);
  process.exit(0);
}

const base = { accessKeyId: "lab-key-id", secretAccessKey: "lab-secret-not-real", bucket: "b1" };
const minio = new S3Client({ ...base, endpoint: "http://d2-minio:9000" });

console.log("\n== O1 presign defaults (custom endpoint, no region) ==");
const u1 = minio.presign("a/x.txt");
console.log(mask(u1));
console.log(`expires=${q(u1, "X-Amz-Expires")} credential=${q(u1, "X-Amz-Credential")} signedHeaders=${q(u1, "X-Amz-SignedHeaders")}`);

console.log("\n== O2 presign PUT, expiresIn 60 ==");
const u2 = minio.presign("a/x.txt", { method: "PUT", expiresIn: 60 });
console.log(`expires=${q(u2, "X-Amz-Expires")} method in URL? ${/[?&]method=/i.test(u2)} same signature as GET? ${q(u1, "X-Amz-Signature") === q(u2, "X-Amz-Signature")}`);

console.log("\n== O3 region: custom endpoint with region us-east-1 ==");
const u3 = new S3Client({ ...base, endpoint: "http://d2-minio:9000", region: "us-east-1" }).presign("a/x.txt");
console.log(`credential=${q(u3, "X-Amz-Credential")}`);

console.log("\n== O4 no endpoint, no region (AWS default) ==");
const u4 = new S3Client(base).presign("a/x.txt");
console.log(`host=${new URL(u4).host} path=${new URL(u4).pathname} credential=${q(u4, "X-Amz-Credential")}`);
const u4v = new S3Client({ ...base, region: "eu-west-1", virtualHostedStyle: true }).presign("a/x.txt");
console.log(`virtualHostedStyle + eu-west-1: host=${new URL(u4v).host} path=${new URL(u4v).pathname}`);

console.log("\n== O5 file() is lazy: no request until a read ==");
const f = minio.file("a/x.txt");
console.log(`file(): ${f.constructor.name} name=${f.name} size=${f.size} instanceof Blob=${f instanceof Blob}`);

console.log("\n== O6 new Response(s3file) and Bun.serve returning an S3File ==");
const r = new Response(f);
console.log(`new Response(s3file): status=${r.status} location host=${new URL(r.headers.get("location")!).host} expires=${q(r.headers.get("location")!, "X-Amz-Expires")}`);
const server = Bun.serve({ port: 0, fetch: () => new Response(minio.file("a/x.txt")) });
const res = await fetch(`http://127.0.0.1:${server.port}/`, { redirect: "manual" });
console.log(`Bun.serve: status=${res.status} location=${mask(res.headers.get("location") ?? "none")}`);
server.stop(true);

console.log("\n== O7 errors Bun raises before any request ==");
try { new S3Client({ bucket: "b1", endpoint: "http://d2-minio:9000" }).presign("k"); console.log("no credentials: presign returned"); } catch (e) { err("no credentials", e); }
try { minio.presign(""); console.log("empty key: presign returned"); } catch (e) { err("empty key", e); }
try { minio.presign("k", { method: "FOO" as any }); console.log("method FOO: presign returned"); } catch (e) { err("method FOO", e); }

console.log("\n== O8 a read with no S3 server reachable ==");
try { await minio.file("a/x.txt").text(); console.log("read returned"); } catch (e) { err("text() with d2-minio absent", e); }
try { console.log(`exists(): ${await minio.exists("a/x.txt")}`); } catch (e) { err("exists() with d2-minio absent", e); }
