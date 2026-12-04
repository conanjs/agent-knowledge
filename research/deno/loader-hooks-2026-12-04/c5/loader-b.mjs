import { registerHooks } from "node:module";
registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith("/target.mjs")) {
      console.log("[B] load hook called, calling next");
      const r = nextLoad(url, context);
      console.log("[B] next returned:", String(r.source).trim());
      return r;
    }
    return nextLoad(url, context);
  },
});
