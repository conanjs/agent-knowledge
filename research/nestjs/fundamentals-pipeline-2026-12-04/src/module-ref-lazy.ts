import 'reflect-metadata';
import { Controller, Get, Injectable, Module, OnApplicationBootstrap, OnModuleInit, Scope } from '@nestjs/common';
import { ContextIdFactory, LazyModuleLoader, ModuleRef, NestFactory } from '@nestjs/core';
import { call, header, section, tryCase } from './util';

@Injectable() class OtherService {}
@Module({ providers: [OtherService] }) class OtherModule {}            // not exported

let transientCount = 0;
@Injectable({ scope: Scope.TRANSIENT }) class TransientService { readonly n = ++transientCount; }
@Injectable() class LocalService {}

@Injectable()
class Inspector {
  constructor(readonly moduleRef: ModuleRef) {}
}
@Module({ imports: [OtherModule], providers: [Inspector, LocalService, TransientService] })
class AppModule {}

// Lazy module: a service with hooks and a controller.
@Injectable() class LazyService implements OnModuleInit, OnApplicationBootstrap {
  constructor() { console.log('LazyService constructed'); }
  onModuleInit() { console.log('LazyService.onModuleInit called'); }
  onApplicationBootstrap() { console.log('LazyService.onApplicationBootstrap called'); }
}
@Controller('lazy') class LazyController { @Get() get() { return 'lazy route'; } }
@Module({ providers: [LazyService], controllers: [LazyController] }) class LazyModule {}

@Module({ imports: [AppModule] }) class HttpApp {}

async function main() {
  header('module-ref-lazy', ['@nestjs/core']);
  const app = await NestFactory.create(HttpApp, { logger: false });
  await app.listen(0);
  const base = await app.getUrl();
  const ref = app.get(Inspector).moduleRef;

  section('get() a provider of the same module');
  await tryCase(async () => { console.log('found:', ref.get(LocalService).constructor.name); });
  section('get() a provider of another module (not exported), default options');
  await tryCase(async () => { console.log('found:', ref.get(OtherService).constructor.name); });
  section('get() the same with { strict: false }');
  await tryCase(async () => { console.log('found:', ref.get(OtherService, { strict: false }).constructor.name); });
  section('get() a transient provider');
  await tryCase(async () => { console.log('found:', ref.get(TransientService)); });
  section('resolve() a transient provider twice, no context id');
  {
    const [a, b] = await Promise.all([ref.resolve(TransientService), ref.resolve(TransientService)]);
    console.log(`n=${a.n} and n=${b.n}; same instance: ${a === b}`);
  }
  section('resolve() twice with one ContextIdFactory.create() id');
  {
    const id = ContextIdFactory.create();
    const [a, b] = await Promise.all([ref.resolve(TransientService, id), ref.resolve(TransientService, id)]);
    console.log(`n=${a.n} and n=${b.n}; same instance: ${a === b}`);
  }
  section('create() a class that is not a provider');
  {
    class Helper { constructor(readonly local: LocalService) {} }
    Reflect.defineMetadata('design:paramtypes', [LocalService], Helper);
    const h1 = await ref.create(Helper), h2 = await ref.create(Helper);
    console.log(`created ${h1.constructor.name} twice; same instance: ${h1 === h2}; injected: ${h1.local.constructor.name}`);
  }
  section('LazyModuleLoader.load() twice');
  {
    const loader = app.get(LazyModuleLoader);
    const m1 = await loader.load(() => LazyModule);
    const m2 = await loader.load(() => LazyModule);
    console.log(`same ModuleRef: ${m1 === m2}; LazyService from it: ${m1.get(LazyService).constructor.name}`);
    await call(base, 'GET', '/lazy');
  }
  await app.close();
}
main();
