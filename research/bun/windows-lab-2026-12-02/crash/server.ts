import { appendFileSync } from "node:fs";
const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch(req) {
  appendFileSync("D:\\Company\\labs-windows\\bun\\crash\\hits.log", `${new Date().toISOString()} ${req.method} ${new URL(req.url).pathname.slice(0, 60)}... UA=${req.headers.get("user-agent")}\n`);
  return new Response("ok");
}});
await Bun.write("D:\\Company\\labs-windows\\bun\\crash\\port.txt", String(server.port));
