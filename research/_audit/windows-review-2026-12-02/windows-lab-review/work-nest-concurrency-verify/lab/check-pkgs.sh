cd /lab/node_modules/@nestjs
node -e "for (const p of ['locks','idempotency','outbox']) console.log(p, require('/lab/node_modules/@nestjs/' + p + '/package.json').version)"
echo "--- locks/dist/stores"; ls locks/dist/stores
grep -n 'InMemoryLockStore (the default' locks/dist/storage/locks.storage.js
grep -n 'LockNotAcquiredError' locks/dist/locks.service.js | head -5
echo "--- idempotency"
grep -n -E "IDEMPOTENCY_KEY_(IN_USE|REUSED)|status: 4(09|22)|still being processed" idempotency/dist/interceptors/idempotency.interceptor.js
