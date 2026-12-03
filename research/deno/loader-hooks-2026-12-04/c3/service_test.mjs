import { userName } from "./service.mjs";
Deno.test("userName uses the mocked db", () => {
  const got = userName(7);
  if (got !== "mock-7") throw new Error("got " + got);
});
