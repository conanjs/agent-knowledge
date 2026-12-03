import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "virtual:config") {
      return { url: "virtual:config", shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === "virtual:config") {
      return { format: "module", source: 'export default { mode: "virtual", port: 8080 };', shortCircuit: true };
    }
    if (url.endsWith(".txt")) {
      const lines = readFileSync(fileURLToPath(url), "utf8").trim().split("\n");
      return { format: "json", source: JSON.stringify({ lines }), shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
