import { appendFileSync } from "node:fs";

export default {
  scheduled(controller: { cron: string; type: string; scheduledTime?: number }) {
    const groups = Bun.spawnSync(["whoami", "/groups"]).stdout.toString();
    const level = /Mandatory Label\\(\w+) Mandatory Level/.exec(groups)?.[1] ?? "unknown";
    const line = {
      at: new Date().toISOString(),
      cron: controller.cron,
      type: controller.type,
      scheduledTime: controller.scheduledTime ?? null,
      cwd: process.cwd(),
      argv: process.argv,
      execPath: process.execPath,
      integrity: level,
      sessionName: process.env.SESSIONNAME ?? null,
      hasUserProfile: Boolean(process.env.USERPROFILE),
      tempVar: process.env.TEMP ? "set" : "unset",
    };
    appendFileSync("D:\\Company\\labs-windows\\bun\\cron\\runs.jsonl", JSON.stringify(line) + "\n");
  },
};
