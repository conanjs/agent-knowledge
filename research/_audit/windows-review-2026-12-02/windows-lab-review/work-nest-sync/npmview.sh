#!/bin/sh
node -v
for p in @nestjs/core@12.6.3 @nestjs/typeorm@12.0.3 typeorm@1.1.3 pg@8.23.1 @nestjs/schedule@12.0.4 nestjs-cls@7.1.0 @nestjs-cls/transactional@4.0.4 @nestjs-cls/transactional-adapter-typeorm@2.0.4 typescript@6.0.3 @types/node@24.19.4 @types/pg@8.23.1 cron@4.4.0; do
  echo "== $p"
  npm view "$p" version dependencies peerDependencies --json 2>&1 | head -40
done
for p in @nestjs/locks @nestjs/idempotency @nestjs/outbox; do
  echo "== $p"
  npm view "$p" versions dist-tags time.modified --json 2>&1 | head -40
done
