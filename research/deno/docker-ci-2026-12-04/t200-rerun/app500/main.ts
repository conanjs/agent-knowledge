import { handler } from "./handler.ts";

Deno.serve({ hostname: "0.0.0.0", port: 8000 }, handler);
