// T-140 lab, 2026-12-04, Bun 1.4.5 against redis:8 (container d2-redis on network d2-net).
// The host script (run.sh) restarts d2-redis when this script prints RESTART-NOW.
import { RedisClient } from "bun";

const URL_ = "redis://d2-redis:6379";
const log = (...a: unknown[]) => console.log(...a);
const err = (label: string, e: any) => log(`${label}: ${e?.name} code=${e?.code} message=${JSON.stringify(e?.message)}`);
let closes = 0, connects = 0;
setTimeout(() => { console.log("WATCHDOG: 120 s passed, exiting"); process.exit(3); }, 120000).unref();
log(`bun ${Bun.version} (${Bun.revision.slice(0, 9)})`);

const c = new RedisClient(URL_);
c.onconnect = () => { connects++; log(`  event: c.onconnect (#${connects})`); };
c.onclose = (e: any) => { closes++; log(`  event: c.onclose (#${closes}) ${e?.code ?? ""} ${JSON.stringify(e?.message ?? "")}`); };

log("\n== R1 lazy connect, set and get ==");
log(`connected before any command: ${c.connected}`);
log(`set k v → ${JSON.stringify(await c.set("k", "v"))}`);
log(`connected after: ${c.connected}`);
log(`get k → ${JSON.stringify(await c.get("k"))}; get missing → ${JSON.stringify(await c.get("missing"))}`);
const info = (await c.send("INFO", ["server"])) as string;
log(`server: ${info.split("\r\n").filter(l => /^(redis_version|redis_mode):/.test(l)).join(" ")}`);
const hello = (await c.send("HELLO", [])) as any;
log(`HELLO → proto=${hello?.proto} server=${hello?.server} version=${hello?.version}`);

log("\n== R2 expiry ==");
await c.set("t", "1");
log(`expire t 100 → ${await c.expire("t", 100)}; ttl t → ${await c.ttl("t")}; ttl k (no expiry) → ${await c.ttl("k")}; ttl missing → ${await c.ttl("missing")}`);
log(`SET t2 x PX 300 → ${JSON.stringify(await c.send("SET", ["t2", "x", "PX", "300"]))}`);
await Bun.sleep(600);
log(`get t2 after it expired → ${JSON.stringify(await c.get("t2"))}`);
log(`incr n → ${await c.incr("n")}, ${await c.incr("n")}; del n → ${await c.del("n")}; exists n → ${await c.exists("n")}`);

log("\n== R3 hashes ==");
log(`hmset h [a 1 b 2] → ${JSON.stringify(await c.hmset("h", ["a", "1", "b", "2"]))}`);
log(`hget h a → ${JSON.stringify(await c.hget("h", "a"))}; hget h zz → ${JSON.stringify(await c.hget("h", "zz"))}; hmget h [a b zz] → ${JSON.stringify(await c.hmget("h", ["a", "b", "zz"]))}`);
log(`hincrby h a 5 → ${JSON.stringify(await c.hincrby("h", "a", 5))}; HGETALL → ${JSON.stringify(await c.send("HGETALL", ["h"]))}`);
try { await c.incr("h"); } catch (e) { err("incr on a hash", e); }

log("\n== R4 pub/sub ==");
const sub = await c.duplicate();
const got: string[] = [];
await sub.subscribe("news", (msg: string, ch: string) => { got.push(`${ch}:${msg}`); log(`  sub received channel=${ch} message=${msg}`); });
log(`publish news hello → ${await c.publish("news", "hello")} receiver(s)`);
await Bun.sleep(200);
try { await sub.set("x", "1"); log("set on the subscribed client worked"); } catch (e) { err("set on the subscribed client", e); }
try { log(`ping on the subscribed client → ${JSON.stringify(await sub.ping())}`); } catch (e) { err("ping on the subscribed client", e); }
log(`publish to a channel nobody follows → ${await c.publish("nobody", "x")}`);

log("\n== R5 server restart mid-session ==");
const noAuto = new RedisClient(URL_, { autoReconnect: false });
let noAutoClosed = false;
noAuto.onclose = (e: any) => { noAutoClosed = true; log(`  event: noAuto.onclose ${e?.code ?? ""}`); };
await noAuto.get("k");
const closesBefore = closes, connectsBefore = connects;
log("RESTART-NOW");
for (let i = 0; i < 2000 && !noAutoClosed; i++) await Bun.sleep(10); // the server has gone away
log(`after the restart began: new onclose events=${closes - closesBefore}, new onconnect events=${connects - connectsBefore}`);
log(`c.connected while the server is down: ${c.connected}`);
const queued = c.get("k"); // offline queue: sent after reconnect
const v = await Promise.race([queued, Bun.sleep(15000).then(() => "no answer within 15 s")]);
log(`get k issued while down → ${JSON.stringify(v)} (connects so far: ${connects - connectsBefore} new)`);
log(`c.connected=${c.connected}; sub.connected=${sub.connected}`);
log(`publish news after-restart → ${await c.publish("news", "after-restart")} receiver(s)`);
await Bun.sleep(300);
log(`subscriber messages so far: ${JSON.stringify(got)}`);
await Bun.sleep(1500);
log(`1.5 s later: sub.connected=${sub.connected}; publish news later → ${await c.publish("news", "later")} receiver(s); PUBSUB NUMSUB news → ${JSON.stringify(await c.send("PUBSUB", ["NUMSUB", "news"]))}`);
await Bun.sleep(300);
log(`subscriber messages: ${JSON.stringify(got)}`);
try { log(`noAuto.get k → ${JSON.stringify(await noAuto.get("k"))}`); } catch (e) { err("noAuto.get after the restart", e); }
try { await noAuto.connect(); log(`noAuto.connect() then get k → ${JSON.stringify(await noAuto.get("k"))}`); } catch (e) { err("noAuto.connect()", e); }

log("\n== R6 maxRetries: 2 against a closed port ==");
const bad = new RedisClient("redis://d2-redis:6390", { maxRetries: 2 });
try { await bad.get("k"); } catch (e) { err("get with maxRetries 2", e); }

log("\n== R7 enableOfflineQueue: false against a closed port ==");
const noQueue = new RedisClient("redis://d2-redis:6390", { enableOfflineQueue: false, maxRetries: 1 });
try { await noQueue.get("k"); } catch (e) { err("get with enableOfflineQueue false", e); }

log("\n== R8 connectionTimeout: 1000 to an unroutable address ==");
const slow = new RedisClient("redis://10.255.255.1:6379", { connectionTimeout: 1000, autoReconnect: false });
try { await slow.get("k"); } catch (e) { err("get with connectionTimeout 1000", e); }

for (const x of [c, sub, noAuto]) x.close();
log("done");
