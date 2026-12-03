#!/bin/sh
# Decorator kind by tsconfig: standard TC39 (1.3.10) and emitDecoratorMetadata implying legacy (1.3.11).
echo "== bun $(bun --revision)"
cat > /tmp/probe.ts <<'TS'
const meta = new Map<string, any>();
(Reflect as any).metadata = (k: string, v: any) => (target: any, prop?: any) => { meta.set(`${target?.name ?? target?.constructor?.name}:${String(prop ?? "")}:${k}`, v); };
const seen: string[] = [];
function m(...args: any[]) { seen.push(`method decorator: ${args.length} args, 2nd = ${typeof args[1] === "object" && args[1] ? "context kind " + args[1].kind : JSON.stringify(args[1])}`); }
function c(...args: any[]) { seen.push(`class decorator: ${args.length} args${args[1]?.kind ? ", context kind " + args[1].kind : ""}`); }
class Dep {}
@c
class Svc {
  constructor(public dep: Dep, public n: number) {}
  @m run() {}
}
for (const s of seen) console.log(s);
const pt = meta.get("Svc::design:paramtypes");
console.log("design:paramtypes:", pt ? JSON.stringify(pt.map((f: any) => f?.name)) : "none");
TS
for cfg in none '{"compilerOptions":{"experimentalDecorators":true}}' '{"compilerOptions":{"emitDecoratorMetadata":true}}' '{"compilerOptions":{"experimentalDecorators":true,"emitDecoratorMetadata":true}}'; do
  rm -rf /tmp/d; mkdir -p /tmp/d; cp /tmp/probe.ts /tmp/d/probe.ts; cd /tmp/d
  if [ "$cfg" != none ]; then echo "$cfg" > tsconfig.json; echo "-- tsconfig.json: $cfg"; else echo "-- no tsconfig.json"; fi
  bun probe.ts 2>&1
done
