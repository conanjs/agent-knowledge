import 'reflect-metadata';
import { Controller, Get, Injectable, Module, OnApplicationBootstrap, Scope } from '@nestjs/common';
import { DiscoveryModule, DiscoveryService, NestFactory } from '@nestjs/core';
import { header, section } from './util';

export const FeatureFlag = DiscoveryService.createDecorator<string>();

@Injectable() @FeatureFlag('experimental') class SearchV2 {}
@Injectable() @FeatureFlag('stable') class Billing {}
@Injectable() class Plain {}
@Injectable({ scope: Scope.REQUEST }) @FeatureFlag('experimental') class PerRequest {}
@Controller('x') @FeatureFlag('experimental') class XController { @Get() get() { return 1; } }
@Module({ providers: [SearchV2, Billing, Plain, PerRequest], controllers: [XController] }) class FeatureModule {}

@Injectable()
class Explorer implements OnApplicationBootstrap {
  constructor(private readonly discovery: DiscoveryService) {}
  onApplicationBootstrap() {
    section('getProviders() over the whole app');
    const all = this.discovery.getProviders();
    console.log(`providers: ${all.length}`);
    for (const w of all) {
      const flag = this.discovery.getMetadataByDecorator(FeatureFlag, w);
      if (flag !== undefined)
        console.log(`flagged: name=${w.name} flag=${flag} isDependencyTreeStatic=${w.isDependencyTreeStatic()} instance=${w.instance ? w.instance.constructor.name : w.instance}`);
    }
    section('getProviders({ include: [FeatureModule] })');
    console.log(`providers: ${this.discovery.getProviders({ include: [FeatureModule] }).map((w) => w.name).join(', ')}`);
    section('getControllers() with the flag');
    for (const w of this.discovery.getControllers())
      console.log(`controller ${w.name} flag=${this.discovery.getMetadataByDecorator(FeatureFlag, w)}`);
  }
}
@Module({ imports: [DiscoveryModule, FeatureModule], providers: [Explorer] }) class AppModule {}

async function main() {
  header('discovery', ['@nestjs/core']);
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.init();
  await app.close();
}
main();
