// T-200 L12 B1, 2026-12-04: Bun 1.4.5 RedisClient against redis:8 (container t200-l12-redis on network t200-l12-net).
// Does the step-8 re-subscribe in sub.onconnect (s3-and-redis-clients.md) restore delivery after a Redis restart?
// Three duplicate() subscribers, each on its own channel so PUBSUB NUMSUB counts them apart:
//   B1a "news"     the step-8 code as written: onconnect calls subscribe() again
//   B1b "news-ctl" control: no re-subscribe (the original R5 case)
//   B1c "news-c"   onconnect calls unsubscribe() and then subscribe()
// The host script (run.sh) restarts the Redis container when this prints RESTART-NOW, and runs redis-cli
// PUBSUB NUMSUB when it prints HOST-CHECK-NOW (this script then waits 4 s).
import { RedisClient } from "bun";

const URL_ = "redis://t200-l12-redis:6379";
const CH = ["news", "news-ctl", "news-c"];
const log = (...a: unknown[]) => console.log(...a);
const err = (label: string, e: any) => log(`${label}: ${e?.name} code=${e?.code} message=${JSON.stringify(e?.message)}`);
setTimeout(() => { log("WATCHDOG: 120 s passed, exiting"); process.exit(3); }, 120000).unref();
log(`bun ${Bun.version} (${Bun.revision.slice(0, 9)})`);

const c = new RedisClient(URL_);
let cConnects = 0;
c.onconnect = () => { cConnects++; log(`  event: c.onconnect (#${cConnects})`); };
log(`set k v → ${JSON.stringify(await c.set("k", "v"))}`);
const info = (await c.send("INFO", ["server"])) as string;
log(`server: ${info.split("\r\n").filter((l) => /^redis_version:/.test(l)).join(" ")}`);

const got: Record<string, string[]> = { news: [], "news-ctl": [], "news-c": [] };
const handler = (tag: string) => (message: string, channel: string) => {
  got[channel].push(message);
  log(`  ${tag} received channel=${channel} message=${message}`);
};

// B1a: the step-8 code from s3-and-redis-clients.md, as written there.
const sub = await c.duplicate();
let subConnects = 0;
const listen = () => sub.subscribe("news", handler("sub"));
log(`B1a first listen() → ${JSON.stringify(await listen())}`);
sub.onconnect = () => {
  subConnects++;
  log(`  event: sub.onconnect (#${subConnects}), calling listen()`);
  listen().then((r) => log(`  sub re-subscribe resolved → ${JSON.stringify(r)}`)).catch((e) => err("  sub re-subscribe rejected", e));
};

// B1b: control, no re-subscribe; onconnect only logs.
const ctl = await c.duplicate();
let ctlConnects = 0;
log(`B1b subscribe → ${JSON.stringify(await ctl.subscribe("news-ctl", handler("ctl")))}`);
ctl.onconnect = () => { ctlConnects++; log(`  event: ctl.onconnect (#${ctlConnects}), no re-subscribe`); };

// B1c: unsubscribe, then subscribe.
const subC = await c.duplicate();
let subCConnects = 0;
const listenC = () => subC.subscribe("news-c", handler("subC"));
log(`B1c first listenC() → ${JSON.stringify(await listenC())}`);
subC.onconnect = () => {
  subCConnects++;
  log(`  event: subC.onconnect (#${subCConnects}), calling unsubscribe() then listenC()`);
  subC.unsubscribe("news-c")
    .then((r) => { log(`  subC unsubscribe resolved → ${JSON.stringify(r)}`); return listenC(); })
    .then((r) => log(`  subC re-subscribe resolved → ${JSON.stringify(r)}`))
    .catch((e) => err("  subC unsubscribe/re-subscribe rejected", e));
};

const numsub = async () => JSON.stringify(await c.send("PUBSUB", ["NUMSUB", ...CH]));
const publishAll = async (msg: string) => {
  const r: string[] = [];
  for (const ch of CH) r.push(`${ch}=${await c.publish(ch, msg)}`);
  return r.join(" ");
};
const state = () => `sub.connected=${sub.connected} ctl.connected=${ctl.connected} subC.connected=${subC.connected}`;

log("\n== before the restart ==");
log(`PUBSUB NUMSUB ${CH.join(" ")} → ${await numsub()}`);
log(`publish "before" → receivers ${await publishAll("before")}`);
await Bun.sleep(300);
log(`delivered: ${JSON.stringify(got)}`);

log("\n== restart ==");
const noAuto = new RedisClient(URL_, { autoReconnect: false }); // only to see the server go away
let noAutoClosed = false;
noAuto.onclose = () => { noAutoClosed = true; log("  event: noAuto.onclose (server went away)"); };
await noAuto.get("k");
log("RESTART-NOW");
for (let i = 0; i < 3000 && !noAutoClosed; i++) await Bun.sleep(10);
log(`server gone seen: ${noAutoClosed}; ${state()}`);
const v = await Promise.race([c.get("k"), Bun.sleep(20000).then(() => "no answer within 20 s")]);
log(`c.get("k") through the offline queue → ${JSON.stringify(v)}`);
for (let i = 0; i < 1500 && (subConnects < 1 || ctlConnects < 1 || subCConnects < 1); i++) await Bun.sleep(10);
log(`onconnect counts after the restart: c=${cConnects} sub=${subConnects} ctl=${ctlConnects} subC=${subCConnects}`);
await Bun.sleep(1000); // let the re-subscribe calls finish

log("\n== after the restart ==");
log(`${state()}`);
log(`PUBSUB NUMSUB ${CH.join(" ")} → ${await numsub()}`);
log(`publish "after-restart" → receivers ${await publishAll("after-restart")}`);
await Bun.sleep(300);
log(`delivered: ${JSON.stringify(got)}`);
log("HOST-CHECK-NOW");
await Bun.sleep(4000);
log(`4 s later: ${state()}; PUBSUB NUMSUB → ${await numsub()}`);
log(`publish "later" → receivers ${await publishAll("later")}`);
await Bun.sleep(300);
log(`delivered: ${JSON.stringify(got)}`);
log(`count per channel: ${CH.map((ch) => `${ch}=${got[ch].length}`).join(" ")}`);

for (const x of [c, sub, ctl, subC, noAuto]) x.close();
log("done");
