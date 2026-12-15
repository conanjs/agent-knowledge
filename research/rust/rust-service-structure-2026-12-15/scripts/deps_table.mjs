// Prints, for every package of the shop workspace, the workspace crates and
// the third-party crates it lists under [dependencies] (cargo metadata, --no-deps).
import { execFileSync } from "node:child_process";
const meta = JSON.parse(execFileSync("cargo", ["+stable", "metadata", "--format-version", "1", "--no-deps"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
const members = new Set(meta.packages.map((p) => p.name));
const kinds = { api: "binary + library", worker: "binary + library", probes: "lab driver", brokerlab: "lab driver", orders: "business area", inventory: "business area", payments: "business area" };
const order = ["orders", "inventory", "payments", "envcfg", "db", "outbox", "eventwire", "redisbus", "acmepay", "queries", "api", "worker", "probes", "brokerlab"];
console.log("package | kind | workspace crates it depends on | third-party crates it depends on");
for (const name of order) {
  const p = meta.packages.find((x) => x.name === name);
  const normal = p.dependencies.filter((d) => d.kind === null);
  const inside = normal.filter((d) => members.has(d.name)).map((d) => d.name).sort();
  const outside = normal.filter((d) => !members.has(d.name)).map((d) => d.name).sort();
  console.log(`${name} | ${kinds[name] ?? "technical"} | ${inside.join(", ") || "-"} | ${outside.join(", ") || "-"}`);
}
