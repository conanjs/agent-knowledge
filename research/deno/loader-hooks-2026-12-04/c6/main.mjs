import * as mod from "node:module";
console.log("typeof registerHooks:", typeof mod.registerHooks);
console.log("typeof register:", typeof mod.register);
try {
  mod.register("./hooks.mjs", import.meta.url);
  console.log("register returned without throwing");
} catch (e) {
  console.log("register threw:", e?.name, "-", e?.code ?? "", "-", e?.message);
}
