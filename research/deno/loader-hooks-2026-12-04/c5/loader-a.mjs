import { registerHooks } from "node:module";
registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith("/target.mjs")) {
      console.log("[A] load hook called");
      const r = nextLoad(url, context);
      console.log("[A] got back from next");
      return { format: "module", source: 'export default "from A";', shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
