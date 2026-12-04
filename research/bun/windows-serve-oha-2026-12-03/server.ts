// T-31: a static Response route against a handler that returns the same Response, as in Bun's routing docs
// ("at least a 15% performance improvement over manually returning a Response object", docs/runtime/http/routing.mdx at bun-v1.4.5).
const server = Bun.serve({
  port: 3000,
  hostname: "127.0.0.1",
  routes: {
    "/s": new Response("OK"),
    "/h": () => new Response("OK"),
  },
});
console.log(`ready bun ${Bun.version} ${server.url}`);
