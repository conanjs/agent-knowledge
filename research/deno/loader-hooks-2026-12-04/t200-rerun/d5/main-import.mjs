// T-200 D5: no register() call; only a loader given on the command line could serve virtual:async.
try {
  const m = await import("virtual:async");
  console.log("import result:", m.default);
} catch (e) {
  console.log("import failed:", e?.name, "-", e?.message?.split("\n")[0]);
}
