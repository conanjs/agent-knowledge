set +e
mkdir -p /lab && cd /src && tar --exclude=./out -cf - . | (cd /lab && tar -xf -)
cd /lab
npm ci --no-audit --no-fund > /src/out/npm.txt 2>&1
npm install --no-save --no-audit --no-fund @nestjs/schedule@12.0.4 pg@8.23.1 @types/pg@8.23.1 >> /src/out/npm.txt 2>&1
node -e "const v=p=>require(p+'/package.json').version;console.log('node',process.version,'core',v('@nestjs/core'),'common',v('@nestjs/common'),'express',v('@nestjs/platform-express'),'schedule',v('@nestjs/schedule'),'cv',v('class-validator'),'ct',v('class-transformer'),'ts',v('typescript'),'pg',v('pg'),'types-pg',v('@types/pg'))" > /src/out/versions.txt 2>&1
uname -m >> /src/out/versions.txt
npx tsc -p tsconfig.json > /src/out/tsc.txt 2>&1; echo "tsc-exit=$?" >> /src/out/tsc.txt
npx tsc -p tsconfig.art.json > /src/out/tsc-art.txt 2>&1; echo "tsc-art-exit=$?" >> /src/out/tsc-art.txt
run() { name=$1; shift; "$@" > /src/out/$name.txt 2>&1; echo "exit=$?" >> /src/out/$name.txt; }
run lifecycle node dist/lifecycle/probe-lifecycle.js
run p503 node dist/lifecycle/probe-503.js
run extra-listener node dist/lifecycle/probe-extra-listener.js
run nohooks node dist/lifecycle/probe-nohooks.js
node dist/lifecycle/probe-nohooks.js child > /src/out/nohooks-shell.txt 2>&1; echo "shell exit status: $?" >> /src/out/nohooks-shell.txt
run scoped-guard env SCOPED_APP_GUARD=1 node dist/pipeline/probe-pipeline-order.js express
run scoped-filter-plain env SCOPED_APP_FILTER=1 "CASES=plain handler,middleware (module-bound)" node dist/pipeline/probe-pipeline-order.js express
run singleton-plain env "CASES=plain handler,middleware (module-bound)" node dist/pipeline/probe-pipeline-order.js express
run singleton node dist/pipeline/probe-pipeline-order.js express
run di node dist/di/probe-di.js
run fix-scopes-inquirer node dist/fix/probe-fix-scopes.js inquirer
run fix-scopes-appget node dist/fix/probe-fix-scopes.js appget
run v-scopes node dist/verify/v-scopes.js inquirer
run v-appget-default node dist/verify/v-scopes.js appget-default
run v-appget-noabort node dist/verify/v-scopes.js appget-noabort
run scopes node dist/scopes/probe-scopes.js
run validation node dist/validation/probe-validation.js
run unknown-errors node dist/validation/probe-unknown-errors.js
run v-nested node dist/verify/v-nested.js
run v-cron node dist/verify/v-cron.js
echo done
