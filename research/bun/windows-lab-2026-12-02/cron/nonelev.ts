const job = "D:\\Company\\labs-windows\\bun\\cron\\job.ts";
try {
  const r = await Bun.cron(job, "* * * * *", "kbnonelev");
  console.log("registered:", r);
} catch (e: any) {
  console.log("rejected:", e?.name, JSON.stringify(e?.message), e?.code ?? "");
}
const q = Bun.spawnSync(["schtasks", "/query", "/tn", "bun-cron-kbnonelev"]);
console.log("query exit", q.exitCode, q.stderr.toString().trim());
