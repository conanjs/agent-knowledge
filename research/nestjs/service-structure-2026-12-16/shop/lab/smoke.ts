import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ApiModule } from '../src/api.module';
import { setUpApi } from '../src/api.setup';
import { FakeProvider } from '../test/fakes/fake-provider';
import { PORTS, labVars, openDataSource, resetDatabase, state, title, versions } from './common';

async function main(): Promise<void> {
  await versions();
  title('SMOKE', 'the API program end to end');
  console.log('migrations applied:', (await resetDatabase()).join(', '));
  const provider = new FakeProvider({ declineOver: 1000 });
  await provider.listen(PORTS.provider);
  const app = await NestFactory.create<NestExpressApplication>(ApiModule.forRoot(labVars), { logger: false });
  setUpApi(app);
  await app.listen(PORTS.api, '127.0.0.1');
  const ds = await openDataSource();
  const post = async (body: unknown): Promise<string> => {
    const r = await fetch(`http://127.0.0.1:${PORTS.api}/orders`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return `${r.status} ${await r.text()}`;
  };
  console.log('start                 ', await state(ds));
  console.log('POST pen x2 ->', await post({ sku: 'pen', qty: 2 }));
  console.log('after accepted order  ', await state(ds));
  console.log('POST pen x7 ->', await post({ sku: 'pen', qty: 7 }));
  console.log('after declined order  ', await state(ds));
  console.log('GET /order-summaries ->', await (await fetch(`http://127.0.0.1:${PORTS.api}/order-summaries`)).text());
  await ds.destroy();
  await app.close();
  await provider.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
