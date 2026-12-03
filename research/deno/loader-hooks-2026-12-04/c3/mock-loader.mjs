import { registerHooks } from "node:module";
registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith("/db.mjs")) {
      return { format: "module", source: 'export function getUser(id) { return { id, name: "mock-" + id }; }', shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
