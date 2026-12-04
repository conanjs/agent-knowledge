// T-200 D5: spawn the running deno binary with Node-style arguments, as a Node.js program would.
import { spawnSync } from "node:child_process";
const args = ["--experimental-loader", "./hooks.mjs", "main-import.mjs"];
console.log("execPath:", process.execPath, "args:", JSON.stringify(args));
const r = spawnSync(process.execPath, args, { encoding: "utf8" });
console.log("child status:", r.status, "error:", r.error?.message ?? null);
console.log("child stdout:", JSON.stringify(r.stdout));
console.log("child stderr:", JSON.stringify(r.stderr));
