import { register } from "node:module";
register("./hooks.mjs", import.meta.url);
try {
  const m = await import("virtual:async");
  console.log("import result:", m.default);
} catch (e) {
  console.log("import failed:", e?.name, "-", e?.message?.split("\n")[0]);
}
