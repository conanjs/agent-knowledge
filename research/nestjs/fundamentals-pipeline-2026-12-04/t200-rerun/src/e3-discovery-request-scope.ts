// T-200 L7 case E3: a request-scoped provider seen through DiscoveryService.
// Compares the wrapper's `instance` (read at onApplicationBootstrap) with the instances injected while serving requests.
import 'reflect-metadata';
import { Controller, Get, Injectable, Module, OnApplicationBootstrap, Scope } from '@nestjs/common';
import { DiscoveryModule, DiscoveryService, NestFactory } from '@nestjs/core';
import { call, header, section } from './util';

let constructed = 0;
@Injectable({ scope: Scope.REQUEST })
class PerRequest {
  readonly n: number;
  constructor() { this.n = ++constructed; }
  whoAmI() { return `PerRequest n=${this.n}`; }
}
const injected: PerRequest[] = [];
@Controller('r')
class RController {
  constructor(private readonly p: PerRequest) {}
  @Get() get() { injected.push(this.p); return { n: this.p.n, who: this.p.whoAmI() }; }
}

let wrapperRef: any;
let instanceAtBootstrap: any;
@Injectable()
class Explorer implements OnApplicationBootstrap {
  constructor(private readonly discovery: DiscoveryService) {}
  onApplicationBootstrap() {
    section('onApplicationBootstrap: the PerRequest wrapper from getProviders()');
    const w = this.discovery.getProviders().find((x) => x.metatype === PerRequest)!;
    wrapperRef = w;
    instanceAtBootstrap = w.instance;
    const i = w.instance as any;
    console.log(`name=${w.name} scope=${w.scope} isDependencyTreeStatic=${w.isDependencyTreeStatic()} isTransient=${w.isTransient}`);
    console.log(`instance: ${i === undefined ? 'undefined' : i === null ? 'null' : `constructor=${i.constructor?.name} instanceof PerRequest=${i instanceof PerRequest}`}`);
    console.log(`instance.n=${i?.n} | own keys: ${JSON.stringify(i ? Object.keys(i) : null)} | constructor runs so far: ${constructed}`);
    try { console.log(`instance.whoAmI() -> ${i.whoAmI()}`); } catch (e: any) { console.log(`instance.whoAmI() threw ${e?.constructor?.name}: ${e?.message}`); }
    const c = this.discovery.getControllers().find((x) => x.metatype === RController)!;
    console.log(`controller RController (injects PerRequest): isDependencyTreeStatic=${c.isDependencyTreeStatic()}`);
  }
}
@Module({ imports: [DiscoveryModule], controllers: [RController], providers: [PerRequest, Explorer] })
class AppModule {}

async function main() {
  header('e3-discovery-request-scope', ['@nestjs/core']);
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  const base = await app.getUrl();
  section('two requests to a controller that injects PerRequest');
  await call(base, 'GET', '/r');
  await call(base, 'GET', '/r');
  section('identity');
  console.log(`constructor runs: ${constructed}`);
  console.log(`request 1 instance === wrapper.instance at bootstrap: ${injected[0] === instanceAtBootstrap}`);
  console.log(`request 2 instance === wrapper.instance at bootstrap: ${injected[1] === instanceAtBootstrap}`);
  console.log(`request 1 instance === request 2 instance: ${injected[0] === injected[1]}`);
  console.log(`wrapper.instance now === wrapper.instance at bootstrap: ${wrapperRef.instance === instanceAtBootstrap}`);
  console.log(`wrapper.instance now: n=${wrapperRef.instance?.n}, request instances: n=${injected.map((x) => x.n).join(', ')}`);
  await app.close();
}
main();
