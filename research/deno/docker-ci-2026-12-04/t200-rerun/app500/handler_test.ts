import { handler } from "./handler.ts";

Deno.test("health returns ok", async () => {
  const res = handler(new Request("http://x/health"));
  if ((await res.text()) !== "ok") throw new Error("bad health");
});

Deno.test("root returns json", async () => {
  const res = handler(new Request("http://x/"));
  const body = await res.json();
  if (body.hello !== "docker") throw new Error("bad body");
});
