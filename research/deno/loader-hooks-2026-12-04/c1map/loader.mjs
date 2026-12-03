import { registerHooks } from "node:module";
registerHooks({
  resolve(specifier, context, nextResolve) {
    console.log("[resolve]", specifier);
    if (specifier === "greeting") {
      return nextResolve("./greeting-impl.mjs", context);
    }
    return nextResolve(specifier, context);
  },
});
