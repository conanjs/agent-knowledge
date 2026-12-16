// C1 to C7: configuration. Needs nothing but Node (C2 starts the API program with a variable missing: it exits before it connects).
import { spawnSync } from 'node:child_process';
import { connect } from 'node:net';
import { join } from 'node:path';
import { inspect } from 'node:util';
import { Inject, Injectable, Logger, Module } from '@nestjs/common';
import { ConfigModule, ConfigService, type ConfigType, registerAs } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { z } from 'zod';
import { apiSections } from '../src/api.module';
import { PaymentsConfig } from '../src/areas/payments';
import { ConfigError, Secret, loadSettings, type Section } from '../src/platform/config';
import { DatabaseConfig } from '../src/platform/database';
import { workerSections } from '../src/worker.module';
import { PORTS, errorLine, labVars, title, versions } from './common';

const keysOf = (sections: readonly Section[]): string[] => sections.flatMap((s) => Object.keys((s.schema as unknown as { shape: object }).shape));
const prefixes = (keys: string[]): string => [...new Set(keys.map((k) => `${k.split('_')[0]}_`))].join(' ');
const indent = (text: string): string => text.split('\n').map((l) => `  ${l}`).join('\n');
const portOpen = (port: number): Promise<boolean> =>
  new Promise((resolve) => {
    const socket = connect(port, '127.0.0.1');
    socket.once('connect', () => (socket.destroy(), resolve(true))).once('error', () => resolve(false));
  });

async function main(): Promise<void> {
  await versions();
  const broken = { ...labVars, HTTP_PORT: 'eighty', DB_PASSWORD: undefined, PAYMENTS_API_KEY: 'short', ORDERS_MAX_QTY: '0' };

  // ------------------------------------------------------------------ C1
  title('C1', 'one loader, a plain object in, every problem of every section in one error');
  console.log('four variables are wrong: HTTP_PORT=eighty, DB_PASSWORD unset, PAYMENTS_API_KEY=short, ORDERS_MAX_QTY=0');
  try {
    loadSettings(broken, apiSections);
  } catch (error) {
    console.log(indent((error as ConfigError).message));
  }
  const settings = loadSettings(labVars, apiSections);
  const payments = settings.get(PaymentsConfig);
  console.log(`valid variables -> PaymentsConfig.timeoutMs is a ${typeof payments.timeoutMs} (${payments.timeoutMs}), DatabaseConfig.port is a ${typeof settings.get(DatabaseConfig).port}`);
  console.log(`the sections are frozen: ${Object.isFrozen(payments)}`);

  // ------------------------------------------------------------------ C2
  title('C2', 'each program validates its own sections and exits before it listens');
  console.log(`api    reads ${keysOf(apiSections).length} variables, prefixes: ${prefixes(keysOf(apiSections))}`);
  console.log(`worker reads ${keysOf(workerSections).length} variables, prefixes: ${prefixes(keysOf(workerSections))}`);
  const workerOnly = Object.fromEntries(Object.entries(labVars).filter(([k]) => /^(DB_|REDIS_|WORKER_)/.test(k)));
  console.log(`worker sections from only DB_ and REDIS_ variables -> ${(() => { try { loadSettings(workerOnly, workerSections); return 'ok'; } catch (e) { return errorLine(e); } })()}`);
  console.log(`api sections from the same variables               -> ${(() => { try { loadSettings(workerOnly, apiSections); return 'ok'; } catch (e) { return (e as Error).message.split('\n')[0]; } })()}`);
  for (const program of ['main.js', 'worker.js']) {
    const env: NodeJS.ProcessEnv = { ...process.env, ...labVars, NO_COLOR: '1', DB_PORT: '1', HTTP_PORT: String(PORTS.api2) };
    delete env.DB_PASSWORD;
    env.REDIS_URL = 'not a url';
    const r = spawnSync(process.execPath, [join(__dirname, '..', 'src', program)], { encoding: 'utf8', env });
    console.log(`$ node dist/${program}   (DB_PASSWORD unset, REDIS_URL="not a url")`);
    console.log(indent((r.stdout + r.stderr).trim()));
    console.log(`  [exit ${r.status}]; lines from Nest in the output: ${(r.stdout + r.stderr).split('\n').filter((l) => l.includes('[Nest]')).length}; port ${PORTS.api2} open afterwards: ${await portOpen(PORTS.api2)}`);
  }

  // ------------------------------------------------------------------ C3
  title('C3', 'a secret in a typed section: what each way of printing shows');
  const plain = { providerUrl: 'http://provider.test', apiKey: 'sk_test_lab_only_key' };
  const print = (name: string, value: unknown): void => {
    const logged: string[] = [];
    const logger = new Logger('Config');
    const original = process.stdout.write.bind(process.stdout);
    process.stdout.write = ((chunk: string) => (logged.push(String(chunk)), true)) as typeof process.stdout.write;
    logger.log(value);
    process.stdout.write = original;
    const nest = logged.join('').replace(/\x1b\[[0-9;]*m/g, '').replace(/^\[Nest\] \d+ +- \S+ \S+ \S+ +/, '').replace(/\s+/g, ' ').trim();
    console.log(`${name}`);
    console.log(`  console.log / util.inspect : ${inspect(value, { breakLength: Infinity })}`);
    console.log(`  JSON.stringify             : ${JSON.stringify(value)}`);
    console.log(`  Nest Logger.log(object)    : ${nest}`);
  };
  print('apiKey as a plain string:', plain);
  print('apiKey as a Secret:', payments);
  console.log(`  template string            : ${`key=${payments.apiKey}`}`);
  console.log(`  Object.keys / spread copy  : ${JSON.stringify(Object.keys(payments.apiKey))} / ${JSON.stringify({ ...payments.apiKey })}`);
  console.log(`  reveal() (the one way out) : ${payments.apiKey.reveal() === labVars.PAYMENTS_API_KEY ? 'the value (compared, not printed)' : 'mismatch'}`);
  class LeakySecret {
    constructor(private readonly value: string) {}
    toString(): string {
      return '[REDACTED]';
    }
  }
  console.log(`a class with a TypeScript "private" field and only toString():`);
  console.log(`  template string ${`${new LeakySecret('sk_test_lab_only_key')}`} | JSON.stringify ${JSON.stringify(new LeakySecret('sk_test_lab_only_key'))} | util.inspect ${inspect(new LeakySecret('sk_test_lab_only_key'))}`);
  void Secret;

  // ------------------------------------------------------------------ C4
  title('C4', 'process.env read where the value is used');
  const overLimit = (qty: number): boolean => qty > Number(process.env.ORDERS_MAX_QTY); // read at call time
  delete process.env.ORDERS_MAX_QTY;
  console.log(`ORDERS_MAX_QTY unset: the program starts; Number(undefined) = ${Number(undefined)}; is 5000 over the limit? ${overLimit(5000)}`);
  process.env.ORDERS_MAX_QTY = '1O0'; // letter O
  console.log(`ORDERS_MAX_QTY=1O0 (a letter O): the program starts; is 5000 over the limit? ${overLimit(5000)}`);
  delete process.env.ORDERS_MAX_QTY;
  console.log(`the same two inputs through the section -> ${(() => { try { loadSettings({ ...labVars, ORDERS_MAX_QTY: '1O0' }, apiSections); return 'ok'; } catch (e) { return (e as Error).message.replace(/\n\s*/g, ' '); } })()}`);

  // ------------------------------------------------------------------ C5
  title('C5', '@nestjs/config: string keys through ConfigService');
  Object.assign(process.env, { ORDERS_MAX_QTY: '8' });
  @Module({ imports: [ConfigModule.forRoot({ ignoreEnvFile: true })] })
  class StringKeys {}
  const c5 = await NestFactory.createApplicationContext(StringKeys, { logger: false });
  const config = c5.get(ConfigService);
  const typed = config.get<number>('ORDERS_MAX_QTY');
  console.log(`get<number>('ORDERS_MAX_QTY') -> ${JSON.stringify(typed)} (typeof ${typeof typed}); that value + 1 = ${JSON.stringify((typed as number) + 1)}`);
  console.log(`get('ORDRES_MAX_QTY') (a typo) -> ${String(config.get('ORDRES_MAX_QTY'))}; the application started`);
  console.log(`getOrThrow('ORDRES_MAX_QTY')   -> ${(() => { try { return String(config.getOrThrow('ORDRES_MAX_QTY')); } catch (e) { return errorLine(e); } })()} (at the first call, not at start)`);
  await c5.close();

  // ------------------------------------------------------------------ C6
  title('C6', '@nestjs/config: one namespaced section per owner (registerAs, forFeature, ConfigType)');
  const ordersConfig = registerAs('orders', () => {
    const env = z.object({ ORDERS_MAX_QTY: z.coerce.number().int().min(1) }).parse(process.env);
    return { maxQty: env.ORDERS_MAX_QTY };
  });
  const paymentsConfig = registerAs('payments', () => {
    const env = z.object({ PAYMENTS_API_KEY: z.string().min(8), PAYMENTS_TIMEOUT_MS: z.coerce.number().int().default(2000) }).parse(process.env);
    return { apiKey: env.PAYMENTS_API_KEY, timeoutMs: env.PAYMENTS_TIMEOUT_MS };
  });
  @Injectable()
  class OrdersLimits {
    constructor(@Inject(ordersConfig.KEY) readonly config: ConfigType<typeof ordersConfig>) {}
  }
  @Injectable()
  class PaymentsClient {
    constructor(@Inject(paymentsConfig.KEY) readonly config: ConfigType<typeof paymentsConfig>) {}
  }
  @Module({ imports: [ConfigModule.forFeature(ordersConfig)], providers: [OrdersLimits] })
  class OrdersArea {}
  @Module({ imports: [ConfigModule.forFeature(paymentsConfig)], providers: [PaymentsClient] })
  class PaymentsArea {}
  @Module({ imports: [ConfigModule.forRoot({ ignoreEnvFile: true }), OrdersArea, PaymentsArea] })
  class Namespaced {}
  const start = async (): Promise<string> => {
    try {
      const ctx = await NestFactory.createApplicationContext(Namespaced, { logger: false, abortOnError: false });
      const maxQty = ctx.get(OrdersLimits, { strict: false }).config.maxQty;
      await ctx.close();
      return `started; OrdersLimits.config.maxQty is a ${typeof maxQty} (${maxQty})`;
    } catch (error) {
      const issues = error instanceof z.ZodError ? error.issues.map((i) => `${i.path.join('.')}: ${i.message}`) : [errorLine(error)];
      return `start failed with ${issues.length} problem(s): ${issues.join(' | ')}`;
    }
  };
  Object.assign(process.env, { ORDERS_MAX_QTY: '8', PAYMENTS_API_KEY: 'sk_test_lab_only_key' });
  console.log(`valid variables                           -> ${await start()}`);
  Object.assign(process.env, { ORDERS_MAX_QTY: '0', PAYMENTS_API_KEY: 'short', PAYMENTS_TIMEOUT_MS: 'soon' });
  console.log(`three wrong variables in two sections     -> ${await start()}`);

  title('C7', '@nestjs/config: validationSchema on the environment, and when it runs');
  const schema = z.object({ ORDERS_MAX_QTY: z.coerce.number().int().min(1), PAYMENTS_API_KEY: z.string().min(8), PAYMENTS_TIMEOUT_MS: z.coerce.number().int() });
  console.log('ConfigModule.forRoot({ validationSchema }) is called (as a module file does when it is imported)...');
  const pending = ConfigModule.forRoot({ ignoreEnvFile: true, validationSchema: schema });
  console.log(`  it returned a ${pending instanceof Promise ? 'Promise' : typeof pending}; nothing has been thrown yet`);
  @Module({ imports: [pending] })
  class Validated {}
  const c7 = await NestFactory.createApplicationContext(Validated, { logger: false, abortOnError: false }).then(
    () => 'started',
    (e: Error) => e.message,
  );
  console.log('NestFactory.createApplicationContext(...) rejects with:');
  console.log(indent(c7));
  for (const key of ['ORDERS_MAX_QTY', 'PAYMENTS_API_KEY', 'PAYMENTS_TIMEOUT_MS']) delete process.env[key];

  title('C8', 'a configuration object built at import time');
  process.env.ORDERS_MAX_QTY = '8';
  const first = (await import('./global-config.js')).globalConfig.maxQty;
  process.env.ORDERS_MAX_QTY = '50'; // a second test wants another value
  const second = (await import('./global-config.js')).globalConfig.maxQty;
  console.log(`first import with ORDERS_MAX_QTY=8 -> maxQty ${first}; the variable is changed to 50 and the file imported again -> maxQty ${second}`);
  console.log(`loadSettings(vars) with two objects in the same process -> ${loadSettings({ ...labVars, ORDERS_MAX_QTY: '8' }, apiSections).get((await import('../src/areas/orders/index.js')).OrdersConfig).maxQty} and ${loadSettings({ ...labVars, ORDERS_MAX_QTY: '50' }, apiSections).get((await import('../src/areas/orders/index.js')).OrdersConfig).maxQty}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
