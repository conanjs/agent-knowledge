export function handler(req: Request): Response {
  const url = new URL(req.url);
  if (url.pathname === "/health") return new Response("ok");
  return Response.json({ hello: "docker" });
}
