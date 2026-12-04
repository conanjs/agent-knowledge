import 'reflect-metadata';
import { Injectable, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';
import { caseRun, PG, show, versions } from './common.js';

@Injectable()
class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() { super({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL ?? PG('lab') }) }); }
  async onModuleInit() { await this.$connect(); }
  async onModuleDestroy() { await this.$disconnect(); }
}
@Module({ providers: [PrismaService], exports: [PrismaService] }) class PrismaModule {}

async function main() {
  versions('@nestjs/core', 'prisma', '@prisma/client', '@prisma/adapter-pg');
  const app = await NestFactory.createApplicationContext(PrismaModule, { logger: false });
  const prisma = app.get(PrismaService);
  await caseRun('1. Query through the injected PrismaService', async () => {
    await prisma.$executeRawUnsafe('drop table if exists p_users');
    await prisma.$executeRawUnsafe('create table p_users (id serial primary key, email text not null unique, name text)');
    show('create', await prisma.user.create({ data: { email: 'ann@example.test', name: 'Ann' } }));
    show('findMany', await prisma.user.findMany());
  });
  await caseRun('2. Interactive $transaction that throws; a query through this.prisma inside it', async () => {
    try {
      await prisma.$transaction(async (tx) => {
        await tx.user.create({ data: { email: 'bob@example.test' } });
        show('count inside tx through tx', await tx.user.count());
        show('count inside tx through prisma', await prisma.user.count());
        throw new Error('fail after create');
      });
    } catch (e: any) { show('$transaction rejected with', e.message); }
    show('count after', await prisma.user.count());
    const [n, all] = await prisma.$transaction([prisma.user.count(), prisma.user.findMany({ select: { email: true } })]);
    show('sequential $transaction([count, findMany])', [n, all]);
  });
  await caseRun('3. Unique violation error code', async () => {
    try { await prisma.user.create({ data: { email: 'ann@example.test' } }); }
    catch (e: any) { show('error', [e.constructor.name, e.code]); }
  });
  await app.close();
}
main();
