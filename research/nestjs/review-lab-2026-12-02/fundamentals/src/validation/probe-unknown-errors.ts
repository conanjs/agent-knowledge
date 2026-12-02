import 'reflect-metadata';
import { Body, Controller, Module, Post } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

@Controller()
class C {
  @Post('plain-object') a() { throw { statusCode: 418, message: 'db host 10.0.0.5 refused' }; }
  @Post('error-with-status') b() { const e: any = new Error('internal detail'); e.statusCode = 409; throw e; }
  @Post('json') c(@Body() body: unknown) { return { body }; }
}
@Module({ controllers: [C] }) class AppModule {}

(async () => {
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0, '127.0.0.1');
  const url = await app.getUrl();
  for (const [path, body] of [['/plain-object', '{}'], ['/error-with-status', '{}'], ['/json', '{"a":']] as const) {
    const r = await fetch(url + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
    console.log(`POST ${path} body=${body} -> ${r.status} ${await r.text()}`);
  }
  await app.close();
})();
