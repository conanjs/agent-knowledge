import 'reflect-metadata';
import { Inject, Injectable, Module, Optional, forwardRef, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { CService } from './c.service.js';

async function tryCreate(label: string, mod: any, after?: (ctx: any) => void | Promise<void>, logger: any = false) {
  try {
    const ctx = await NestFactory.createApplicationContext(mod, { abortOnError: false, logger });
    console.log(`[${label}] created`);
    if (after) await after(ctx);
    await ctx.close();
  } catch (err: any) {
    console.log(`[${label}] ${err?.constructor?.name}: ${err?.message}`);
  }
}

// ---------- case 1: missing export ----------
@Injectable() class PriceCalculator { id = Math.random(); }
@Module({ providers: [PriceCalculator] }) class PricingModuleNoExport {}
@Injectable() class CheckoutService { constructor(readonly calc: PriceCalculator) {} }
@Module({ imports: [PricingModuleNoExport], providers: [CheckoutService] }) class CheckoutModule {}

// ---------- case 2: shared instance ----------
@Module({ providers: [PriceCalculator], exports: [PriceCalculator] }) class PricingModule {}
@Injectable() class CartService { constructor(readonly calc: PriceCalculator) {} }
@Injectable() class QuoteService { constructor(readonly calc: PriceCalculator) {} }
@Module({ imports: [PricingModule], providers: [CartService], exports: [CartService] }) class CartModule {}
@Module({ imports: [PricingModule], providers: [QuoteService], exports: [QuoteService] }) class QuoteModule {}
@Module({ imports: [CartModule, QuoteModule] }) class SharedRoot {}

// ---------- case 3: duplicate token ----------
@Module({ providers: [{ provide: 'TAX_RATE', useValue: 0.1 }, { provide: 'TAX_RATE', useValue: 0.2 }] }) class DupModule {}

// ---------- case 4: cycle through a factory ----------
@Injectable() class AService { constructor(@Inject('B_SERVICE') readonly b: any) {} }
@Module({ providers: [AService, { provide: 'B_SERVICE', useFactory: (a: AService) => ({ a }), inject: [AService] }] }) class FactoryCycleModule {}

// ---------- case 4b: the same cycle with forwardRef on both sides ----------
@Injectable() class A2Service { constructor(@Inject(forwardRef(() => 'B2_SERVICE')) readonly b: any) {} }
@Module({ providers: [A2Service, { provide: 'B2_SERVICE', useFactory: (a: A2Service) => ({ a }), inject: [forwardRef(() => A2Service) as any] }] }) class FactoryCycleFwdModule {}

// ---------- case 5: forwardRef on both sides (classes in separate files) ----------
import { DService } from './d.service.js';
@Module({ providers: [CService, DService] }) class FwdModule {}

// ---------- case 7/8: @Optional() and subclasses ----------
class Missing {}
@Injectable() class BaseOpt { constructor(@Optional() readonly dep?: Missing) {} }
@Injectable() class SubOwnCtor extends BaseOpt { constructor(dep?: Missing) { super(dep); } }
@Injectable() class SubNoCtor extends BaseOpt {}
@Module({ providers: [SubOwnCtor] }) class OptOwnModule {}
@Module({ providers: [SubNoCtor] }) class OptNoCtorModule {}

async function main() {
  const v = (p: string) => require(`${p}/package.json`).version;
  console.log(`node ${process.version} core ${v('@nestjs/core')} common ${v('@nestjs/common')} typescript ${v('typescript')}`);

  await tryCreate('1 missing export', CheckoutModule);
  await tryCreate('2 shared', SharedRoot, ctx => {
    const cart = ctx.get(CartService, { strict: false });
    const quote = ctx.get(QuoteService, { strict: false });
    console.log(`same PriceCalculator in CartService and QuoteService: ${cart.calc === quote.calc}`);
  });
  await tryCreate('3 duplicate token (logger warn+error)', DupModule, ctx => {
    console.log(`TAX_RATE resolves to ${ctx.get('TAX_RATE')}`);
  }, ['warn', 'error']);
  await tryCreate('4 factory cycle', FactoryCycleModule);
  await tryCreate('4b factory cycle with forwardRef', FactoryCycleFwdModule, ctx => {
    const a = ctx.get(A2Service);
    const b = ctx.get('B2_SERVICE');
    console.log(`A2Service.b keys=${JSON.stringify(Object.keys(a.b ?? {}))} typeof ${typeof a.b}; B2_SERVICE keys=${JSON.stringify(Object.keys(b ?? {}))}; A2Service.b === B2_SERVICE: ${a.b === b}; B2_SERVICE.a === A2Service: ${b?.a === a}`);
  });
  await tryCreate('5 forwardRef both sides', FwdModule, ctx => {
    const c = ctx.get(CService);
    console.log(`CService.d.c is the same CService: ${c.d.c === c}`);
  });
  try {
    require('./case6.js');
    console.log('[6] loaded without error');
  } catch (err: any) {
    console.log(`[6] ${err?.constructor?.name}: ${err?.message}`);
    console.log(String(err?.stack).split('\n').slice(0, 3).join('\n'));
  }
  await tryCreate('7 subclass with own ctor, parent @Optional()', OptOwnModule, ctx => {
    console.log(`SubOwnCtor.dep = ${ctx.get(SubOwnCtor).dep}`);
  });
  await tryCreate('8 subclass without ctor, parent @Optional()', OptNoCtorModule, ctx => {
    console.log(`SubNoCtor.dep = ${ctx.get(SubNoCtor).dep}`);
  });
}
main();
