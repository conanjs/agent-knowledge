// A tiny fake npm registry on 127.0.0.1:4873, so the trust policy can be
// exercised with --network none. It serves full packuments whose versions
// carry the publishing-trust signals Deno reads (_npmUser.approver,
// _npmUser.trustedPublisher, dist.attestations.provenance) and tarballs
// built on the fly. Nothing is downloaded.
const PORT = 4873;
const BASE = `http://127.0.0.1:${PORT}`;
const DAY = 86_400_000;
const now = Date.now();

type Signal = "plain" | "provenance" | "trusted" | "trusted+provenance" | "staged";
const pkgs: Record<string, { v: string; ageDays: number; signal: Signal }[]> = {
  // staged publish, then a later plain publish: the classic stolen-token pattern
  "tp-staged": [
    { v: "1.0.0", ageDays: 300, signal: "staged" },
    { v: "1.1.0", ageDays: 200, signal: "plain" },
  ],
  // provenance, then trusted publishing WITHOUT provenance
  "tp-prov": [
    { v: "1.0.0", ageDays: 300, signal: "provenance" },
    { v: "1.1.0", ageDays: 200, signal: "trusted" },
  ],
  // provenance, then trusted publishing WITH provenance (an upgrade)
  "tp-up": [
    { v: "1.0.0", ageDays: 300, signal: "provenance" },
    { v: "1.1.0", ageDays: 200, signal: "trusted+provenance" },
  ],
  // ages for the minimum-release-age comparison
  "tp-age": [
    { v: "1.0.0", ageDays: 10, signal: "plain" },
    { v: "1.1.0", ageDays: 2, signal: "plain" },
    { v: "1.2.0", ageDays: 0.05, signal: "plain" },
  ],
};

async function tarball(name: string, v: string): Promise<Uint8Array> {
  const dir = await Deno.makeTempDir();
  await Deno.mkdir(`${dir}/package`);
  await Deno.writeTextFile(`${dir}/package/package.json`,
    JSON.stringify({ name, version: v, type: "module", main: "index.js" }));
  await Deno.writeTextFile(`${dir}/package/index.js`, `export default "${name}@${v}";\n`);
  const out = `${dir}/p.tgz`;
  const r = await new Deno.Command("tar", { args: ["czf", out, "-C", dir, "package"] }).output();
  if (!r.success) throw new Error(new TextDecoder().decode(r.stderr));
  return await Deno.readFile(out);
}
const b64 = (u: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(u)));
const hex = (u: ArrayBuffer) => [...new Uint8Array(u)].map((b) => b.toString(16).padStart(2, "0")).join("");

const tarballs = new Map<string, Uint8Array>();
const packuments = new Map<string, unknown>();
for (const [name, versions] of Object.entries(pkgs)) {
  const doc: any = { name, "dist-tags": {}, versions: {}, time: {} };
  for (const { v, ageDays, signal } of versions) {
    const tgz = await tarball(name, v);
    tarballs.set(`/${name}/-/${name}-${v}.tgz`, tgz);
    const dist: any = {
      tarball: `${BASE}/${name}/-/${name}-${v}.tgz`,
      integrity: "sha512-" + b64(await crypto.subtle.digest("SHA-512", tgz)),
      shasum: hex(await crypto.subtle.digest("SHA-1", tgz)),
    };
    const npmUser: any = { name: "maintainer", email: "m@example.invalid" };
    if (signal === "provenance" || signal === "trusted+provenance") {
      dist.attestations = { url: `${BASE}/attestations/${name}@${v}`, provenance: { predicateType: "https://slsa.dev/provenance/v1" } };
    }
    if (signal === "trusted" || signal === "trusted+provenance") {
      npmUser.trustedPublisher = { id: "github", oidcConfigId: "oidc:example" };
    }
    if (signal === "staged") npmUser.approver = { name: "maintainer" };
    doc.versions[v] = { name, version: v, main: "index.js", dist, _npmUser: npmUser };
    doc.time[v] = new Date(now - ageDays * DAY).toISOString();
    doc["dist-tags"].latest = v;
  }
  doc.time.created = doc.time[versions[0].v];
  doc.time.modified = doc.time[versions.at(-1)!.v];
  packuments.set(`/${name}`, doc);
}

Deno.serve({ hostname: "127.0.0.1", port: PORT, onListen: () => console.error(`registry on ${BASE}`) }, (req) => {
  const path = decodeURIComponent(new URL(req.url).pathname);
  console.error(`[registry] ${req.method} ${path}`);
  if (packuments.has(path)) return Response.json(packuments.get(path));
  if (tarballs.has(path)) return new Response(tarballs.get(path), { headers: { "content-type": "application/octet-stream" } });
  return new Response("not found", { status: 404 });
});
