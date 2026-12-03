#!/bin/sh
for p in @nestjs/core@12.6.3 @nestjs/common@12.6.3 @nestjs/platform-express@12.6.3 @nestjs/platform-fastify@12.6.3 @nestjs/typeorm@12.0.3 typeorm@1.1.3 pg@8.23.1 @nestjs/schedule@12.0.4 nestjs-cls@7.1.0 async-mutex@0.5.0 typescript@6.0.3 @types/node@24.19.4 @types/pg@8.23.1 @nestjs/locks@0.0.6 @nestjs/idempotency@0.0.4 @nestjs/outbox@0.1.4 rxjs@7.8.2 reflect-metadata@0.2.2; do
  printf '%s -> %s\n' "$p" "$(npm view "$p" version 2>&1 | tail -1)"
done
echo "locks versions:"; npm view @nestjs/locks versions --json 2>&1 | tr -d '\n'; echo
echo "idempotency versions:"; npm view @nestjs/idempotency versions --json 2>&1 | tr -d '\n'; echo
echo "outbox versions:"; npm view @nestjs/outbox versions --json 2>&1 | tr -d '\n'; echo
echo "async-mutex latest:"; npm view async-mutex version
echo "nestjs-cls latest:"; npm view nestjs-cls version
echo "typeorm latest:"; npm view typeorm version