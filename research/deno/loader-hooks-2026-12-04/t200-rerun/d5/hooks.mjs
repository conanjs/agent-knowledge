export async function resolve(specifier, context, nextResolve) {
  console.log("[async resolve hook]", specifier);
  if (specifier === "virtual:async") return { url: "virtual:async", shortCircuit: true };
  return nextResolve(specifier, context);
}
export async function load(url, context, nextLoad) {
  if (url === "virtual:async") return { format: "module", source: "export default 'served by module.register hooks';", shortCircuit: true };
  return nextLoad(url, context);
}
