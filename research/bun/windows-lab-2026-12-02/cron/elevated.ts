// Runs elevated (V approves the UAC prompt). Registers Bun's own S4U task, checks the
// 48-trigger cap against the real schtasks, waits for scheduled runs, then removes every task.
import { appendFileSync, writeFileSync, existsSync, readFileSync } from "node:fs";

const dir = "D:\\Company\\labs-windows\\bun\\cron";
const log = `${dir}\\elevated.log`;
const job = `${dir}\\job.ts`;
const runs = `${dir}\\runs.jsonl`;
writeFileSync(log, "");
const say = (...a: unknown[]) => appendFileSync(log, a.map(x => (typeof x === "string" ? x : JSON.stringify(x))).join(" ") + "\n");
const sh = (args: string[]) => {
  const r = Bun.spawnSync(args);
  return { code: r.exitCode, out: r.stdout.toString().trim(), err: r.stderr.toString().trim() };
};
const countTriggers = (xml: string) => (xml.match(/<CalendarTrigger>/g) ?? []).length;
const titles = ["kbnative", "kbcap48", "kbcap45", "kbcap49", "kbcap50"];

try {
  say("start", new Date().toISOString(), "bun", Bun.version, Bun.revision.slice(0, 9));
  const g = sh(["whoami", "/groups"]).out;
  say("integrity:", /Mandatory Label\\(\w+) Mandatory Level/.exec(g)?.[1] ?? "unknown");

  // 1. Bun's own task, every minute
  try {
    say("register kbnative:", await Bun.cron(job, "* * * * *", "kbnative"));
  } catch (e: any) {
    say("register kbnative FAILED:", e?.message);
  }
  const x = sh(["schtasks", "/query", "/tn", "bun-cron-kbnative", "/xml"]);
  writeFileSync(`${dir}\\kbnative.xml`, x.out);
  say("query xml exit", x.code, "triggers", countTriggers(x.out), "logonType", /<LogonType>(\w+)</.exec(x.out)?.[1], "runLevel", /<RunLevel>(\w+)</.exec(x.out)?.[1]);

  // 2. Trigger cap against the real schtasks
  const caps: [string, string][] = [
    ["kbcap48", "0,1,2,3 0-11 * * *"],
    ["kbcap45", "*/7 9-13 * * *"],
    ["kbcap49", "0-6 0-6 * * *"],
    ["kbcap50", "0,1,2,3,4 0-9 * * *"],
  ];
  for (const [t, expr] of caps) {
    try {
      await Bun.cron(job, expr, t);
      const q = sh(["schtasks", "/query", "/tn", `bun-cron-${t}`, "/xml"]);
      say(`cap ${t} '${expr}': registered; schtasks query exit ${q.code}; triggers in stored XML: ${countTriggers(q.out)}`);
    } catch (e: any) {
      const q = sh(["schtasks", "/query", "/tn", `bun-cron-${t}`]);
      say(`cap ${t} '${expr}': threw ${JSON.stringify(e?.message)}; task exists afterwards: ${q.code === 0}`);
    }
  }
  for (const t of ["kbcap48", "kbcap45", "kbcap49", "kbcap50"]) {
    try { await Bun.cron.remove(t); } catch (e: any) { say("remove", t, "failed", e?.message); }
  }

  // 3. Wait for scheduled runs of kbnative (up to 190 s, want 2 runs)
  const t0 = Date.now();
  while (Date.now() - t0 < 190_000) {
    const n = existsSync(runs) ? readFileSync(runs, "utf8").trim().split("\n").filter(Boolean).length : 0;
    if (n >= 2) break;
    await Bun.sleep(5000);
  }
  say("waited ms", Date.now() - t0);
  say("runs.jsonl:\n" + (existsSync(runs) ? readFileSync(runs, "utf8") : "(none)"));
  const v = sh(["schtasks", "/query", "/tn", "bun-cron-kbnative", "/v", "/fo", "list"]);
  say("verbose query:\n" + v.out.split("\n").filter(l => /TaskName|Last Run Time|Last Result|Logon Mode|Run As User|Status|Next Run Time|Task To Run|Start In/.test(l)).map(l => l.replace(/Run As User:.*/, "Run As User: <redacted>")).join("\n"));
} catch (e: any) {
  say("UNEXPECTED", e?.stack ?? String(e));
} finally {
  for (const t of titles) {
    try { await Bun.cron.remove(t); } catch (e: any) { say("final remove", t, "failed", e?.message); }
  }
  const all = sh(["schtasks", "/query", "/fo", "csv", "/nh"]).out.split("\n").filter(l => /bun-cron/i.test(l));
  say("bun-cron tasks left:", all.length, all);
  say("end", new Date().toISOString());
}
