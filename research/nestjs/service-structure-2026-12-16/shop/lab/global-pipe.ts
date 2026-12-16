// R4.4: a global pipe set in main.ts against the same pipe as an APP_PIPE provider, seen from a test.
import 'reflect-metadata';
import { Body, Controller, Module, Post, ValidationPipe } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { IsInt, IsString } from 'class-validator';
import { PORTS, title } from './common';

class CreateThing {
  @IsString() sku: string;
  @IsInt() qty: number;
}

@Controller('things')
class ThingsController {
  @Post()
  create(@Body() body: CreateThing): CreateThing {
    return body;
  }
}

/** Style 1: the module knows nothing of the pipe; main.ts calls app.useGlobalPipes(new ValidationPipe(options)). */
@Module({ controllers: [ThingsController] })
class PipeInMainModule {}

/** Style 2: the pipe is a provider of the module graph. */
@Module({
  controllers: [ThingsController],
  providers: [{ provide: APP_PIPE, useFactory: () => new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }) }],
})
class PipeAsProviderModule {}

async function probe(name: string, root: new () => unknown): Promise<void> {
  // What a test does: build the module graph and start it. main.ts does not run.
  const moduleRef = await Test.createTestingModule({ imports: [root] }).compile();
  const app = moduleRef.createNestApplication();
  await app.listen(PORTS.api2, '127.0.0.1');
  const r = await fetch(`http://127.0.0.1:${PORTS.api2}/things`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sku: 'pen', qty: 'many', isAdmin: true }),
  });
  console.log(`${name}\n  POST {"sku":"pen","qty":"many","isAdmin":true} -> ${r.status} ${await r.text()}`);
  await app.close();
}

async function main(): Promise<void> {
  title('R4.4', 'a test application built from the root module: where the global ValidationPipe is registered');
  await probe('app.useGlobalPipes(...) in main.ts (the test does not run main.ts):', PipeInMainModule);
  await probe('{ provide: APP_PIPE, ... } in a module:', PipeAsProviderModule);
}
main().catch((e) => { console.error(e); process.exit(1); });
