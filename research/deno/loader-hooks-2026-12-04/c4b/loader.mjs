import { registerHooks } from "node:module";
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "virtual:uses-npm") return { url: "virtual:uses-npm", shortCircuit: true };
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === "virtual:uses-npm") {
      return { format: "module", source: Deno.env.get("GEN_SRC"), shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
