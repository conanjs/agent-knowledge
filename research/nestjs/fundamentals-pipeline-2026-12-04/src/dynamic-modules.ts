import 'reflect-metadata';
import { ConfigurableModuleBuilder, Inject, Injectable, Module, OnModuleInit } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { header, section, sleep, tryCase } from './util';

interface IdOptions { prefix: string }
const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } = new ConfigurableModuleBuilder<IdOptions>()
  .setExtras({ isGlobal: false }, (definition, extras) => ({ ...definition, global: extras.isGlobal }))
  .build();

let seq = 0;
@Injectable()
class IdGenerator {
  readonly instance = ++seq;
  constructor(@Inject(MODULE_OPTIONS_TOKEN) readonly options: IdOptions) {
    console.log(`IdGenerator #${this.instance} constructed with options ${JSON.stringify(options)}`);
  }
  next(n: number) { return `${this.options.prefix}_${n}`; }
}
@Module({ providers: [IdGenerator], exports: [IdGenerator] })
class IdGeneratorModule extends ConfigurableModuleClass {}

@Injectable() class UsersService { constructor(readonly ids: IdGenerator) {} }
@Module({ imports: [IdGeneratorModule.register({ prefix: 'usr' })], providers: [UsersService], exports: [UsersService] })
class UsersModule {}
@Injectable() class OrdersService { constructor(readonly ids: IdGenerator) {} }
@Module({ imports: [IdGeneratorModule.register({ prefix: 'ord' })], providers: [OrdersService], exports: [OrdersService] })
class OrdersModule {}
@Module({ imports: [UsersModule, OrdersModule] }) class RegisterApp {}

// A feature module that injects IdGenerator without importing IdGeneratorModule.
@Injectable() class FeatureService { constructor(readonly ids: IdGenerator) {} }
@Module({ providers: [FeatureService] }) class FeatureModule {}
@Module({ imports: [IdGeneratorModule.register({ prefix: 'id', isGlobal: true }), FeatureModule] }) class GlobalApp {}
@Module({ imports: [IdGeneratorModule.register({ prefix: 'id' }), FeatureModule] }) class NotGlobalApp {}

// Async options: the factory waits 200 ms; a consumer logs when it is built.
@Injectable() class Consumer implements OnModuleInit {
  constructor(readonly ids: IdGenerator) { console.log('Consumer constructed, prefix =', ids.options.prefix); }
  onModuleInit() { console.log('Consumer.onModuleInit'); }
}
@Module({
  imports: [IdGeneratorModule.registerAsync({
    useFactory: async () => { console.log('options factory: start'); await sleep(200); console.log('options factory: resolved'); return { prefix: 'async' }; },
  })],
  providers: [Consumer],
})
class AsyncApp {}
@Module({
  imports: [IdGeneratorModule.registerAsync({ useFactory: async () => { await sleep(10); throw new Error('config server unreachable'); } })],
  providers: [Consumer],
})
class AsyncFailApp {}

// A plain async provider (useFactory returning a Promise).
@Injectable() class UsesConn { constructor(@Inject('ASYNC_CONNECTION') readonly conn: { id: string }) { console.log('UsesConn got', JSON.stringify(conn)); } }
@Module({
  providers: [{ provide: 'ASYNC_CONNECTION', useFactory: async () => { await sleep(100); return { id: 'conn-1' }; } }, UsesConn],
})
class AsyncProviderApp {}

async function main() {
  header('dynamic-modules', ['@nestjs/core', '@nestjs/common']);
  section('register() twice with different options');
  {
    const app = await NestFactory.createApplicationContext(RegisterApp, { logger: false });
    const u = app.get(UsersService), o = app.get(OrdersService);
    console.log(`users id: ${u.ids.next(1)} (generator #${u.ids.instance}); orders id: ${o.ids.next(1)} (generator #${o.ids.instance}); same instance: ${u.ids === o.ids}`);
    await app.close();
  }
  section('setExtras isGlobal: true, FeatureModule does not import IdGeneratorModule');
  await tryCase(async () => {
    const app = await NestFactory.createApplicationContext(GlobalApp, { logger: false });
    const f = app.get(FeatureService);
    console.log(`FeatureService got ${f.ids.next(2)}; options keys: ${Object.keys(f.ids.options).join(',')}`);
    await app.close();
  });
  section('same, without isGlobal');
  await tryCase(async () => {
    const app = await NestFactory.createApplicationContext(NotGlobalApp, { logger: false, abortOnError: false });
    await app.close();
  });
  section('registerAsync with an async useFactory');
  {
    const app = await NestFactory.createApplicationContext(AsyncApp, { logger: false });
    console.log('createApplicationContext resolved');
    await app.close();
  }
  section('registerAsync whose factory rejects');
  await tryCase(async () => {
    const app = await NestFactory.createApplicationContext(AsyncFailApp, { logger: false, abortOnError: false });
    console.log('started (unexpected)');
    await app.close();
  });
  section('plain async provider');
  {
    const app = await NestFactory.createApplicationContext(AsyncProviderApp, { logger: false });
    await app.close();
  }
}
main();
