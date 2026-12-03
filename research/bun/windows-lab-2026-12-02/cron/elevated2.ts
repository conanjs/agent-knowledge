// Second elevated run: when each scheduled run starts and ends, and the job's token.
import { appendFileSync, writeFileSync } from "node:fs";

const dir = "D:\\Company\\labs-windows\\bun\\cron";
const log = `${dir}\\elevated2.log`;
writeFileSync(log, "");
const say = (s: string) => appendFileSync(log, `${new Date().toISOString()} ${s}\n`);
const sh = (args: string[]) => {
  const r = Bun.spawnSync(args);
  return { code: r.exitCode, out: r.stdout.toString().trim(), err: r.stderr.toString().trim() };
};
try {
  say(`integrity: ${/Mandatory Label\\(\w+) Mandatory Level/.exec(sh(["whoami", "/groups"]).out)?.[1]}`);
  await Bun.cron(`${dir}\\job2.ts`, "* * * * *", "kbnative2");
  say("registered kbnative2");
  let last = "";
  const t0 = Date.now();
  while (Date.now() - t0 < 215_000) {
    const q = sh(["schtasks", "/query", "/tn", "bun-cron-kbnative2", "/v", "/fo", "csv", "/nh"]);
    const cols = q.out.split('","');
    // CSV columns: 0 HostName, 1 TaskName, 2 Next Run Time, 3 Status, 4 Logon Mode, 5 Last Run Time, 6 Last Result
    const state = `status=${cols[3]} lastRun=${cols[5]} lastResult=${cols[6]}`;
    const bunProcs = sh(["tasklist", "/fi", "IMAGENAME eq bun.exe", "/fo", "csv", "/nh"]).out.split(/\r?\n/).filter(l => l.includes("bun.exe")).length;
    const s = `${state} bunProcesses=${bunProcs}`;
    if (s !== last) { say(s); last = s; }
    await Bun.sleep(2000);
  }
} catch (e: any) {
  say(`UNEXPECTED ${e?.stack ?? e}`);
} finally {
  try { await Bun.cron.remove("kbnative2"); say("removed kbnative2"); } catch (e: any) { say(`remove failed ${e?.message}`); }
  const left = sh(["schtasks", "/query", "/fo", "csv", "/nh"]).out.split(/\r?\n/).filter(l => /bun-cron/i.test(l));
  say(`bun-cron tasks left: ${left.length}`);
}
