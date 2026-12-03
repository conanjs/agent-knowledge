cd /lab
npm install --no-audit --no-fund --loglevel=error >/tmp/npm.log 2>&1 || { cat /tmp/npm.log; exit 1; }
echo "=== versions"
node -v
node -e "for (const p of ['@nestjs/core','@nestjs/common','@nestjs/platform-express','@nestjs/platform-fastify','@nestjs/schedule','typescript','pg','async-mutex','express','fastify']) console.log(p, require(p + '/package.json').version)"
echo "=== Cron typing"
grep -n "export declare function Cron" node_modules/@nestjs/schedule/dist/decorators/cron.decorator.d.ts
echo "=== MiddlewareConsumer.apply typing"
grep -rn "apply(" node_modules/@nestjs/common/interfaces/middleware/middleware-consumer.interface.d.ts
echo "=== build"
npx tsc -p tsconfig.json && echo "build OK"
for c in artifact-old artifact-new cron-old cron-new; do
  echo "=== tsc --noEmit check/$c.ts (lab tsconfig options)"
  printf '{ "extends": "../tsconfig.json", "compilerOptions": { "noEmit": true, "rootDir": "." }, "include": ["%s.ts"] }\n' "$c" > check/tsconfig.$c.json
  npx tsc -p check/tsconfig.$c.json && echo "compiled OK" || echo "tsc exit $?"
done
echo "=== emitter-context.cjs"
node emitter-context.cjs
for p in probe-await-kinds probe-middleware-root probe-artifact-new probe-two-processes; do
  echo "=== $p"
  node dist/$p.js
done
