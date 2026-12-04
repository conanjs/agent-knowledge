// T-200 D2: the lab app with /health answering 500, to test the docs' HEALTHCHECK.
export function handler(req: Request): Response {
  const url = new URL(req.url);
  if (url.pathname === "/health") return new Response("broken", { status: 500 });
  return Response.json({ hello: "docker" });
}
