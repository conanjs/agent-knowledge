import { appendFileSync } from "node:fs";

const out = "D:\\Company\\labs-windows\\bun\\cron\\runs2.jsonl";
export default {
  scheduled(controller: { cron: string; type: string; scheduledTime?: number }) {
    const entry = Date.now();
    const t0 = Date.now();
    const groups = Bun.spawnSync(["whoami", "/groups", "/fo", "csv", "/nh"]).stdout.toString();
    const whoamiMs = Date.now() - t0;
    const level = /Mandatory Label\\(\w+) Mandatory Level/.exec(groups)?.[1] ?? "unknown";
    const admins = groups.split(/\r?\n/).find(l => l.includes("S-1-5-32-544")) ?? "";
    appendFileSync(
      out,
      JSON.stringify({
        processStart: new Date(performance.timeOrigin).toISOString(),
        scheduledEntry: new Date(entry).toISOString(),
        scheduledTime: controller.scheduledTime ? new Date(controller.scheduledTime).toISOString() : null,
        whoamiMs,
        integrity: level,
        administratorsGroupAttributes: admins.split('","').pop()?.replace(/"$/, "") ?? "",
        pid: process.pid,
      }) + "\n",
    );
  },
};
