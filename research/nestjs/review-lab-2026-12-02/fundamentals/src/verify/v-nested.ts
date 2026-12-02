// Verify pass (2026-12-02): nested rules without @ValidateNested()/@Type(), with and without whitelist stripping.
import 'reflect-metadata';
import { Body, Controller, Module, Post, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { IsArray, IsInt, IsString, Min } from 'class-validator';

class LineDto { @IsString() sku: string; @IsInt() @Min(1) qty: number; }
class Undecorated { @IsString() customer: string; lines: LineDto[]; }
class ArrayOnly { @IsString() customer: string; @IsArray() lines: LineDto[]; }

@Controller()
class C {
  @Post('undecorated') a(@Body() dto: Undecorated) { return { dto }; }
  @Post('arrayonly') b(@Body() dto: ArrayOnly) { return { dto }; }
}
@Module({ controllers: [C] }) class AppModule {}

const bad = { customer: 7, lines: [{ sku: 'A', qty: 0 }] };
(async () => {
  for (const [label, pipe] of [
    ['ValidationPipe()', new ValidationPipe()],
    ['{ whitelist: true, transform: true }', new ValidationPipe({ whitelist: true, transform: true })],
  ] as const) {
    const app = await NestFactory.create(AppModule, { logger: false });
    app.useGlobalPipes(pipe);
    await app.listen(0, '127.0.0.1');
    const url = await app.getUrl();
    for (const path of ['/undecorated', '/arrayonly']) {
      const r = await fetch(url + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(bad) });
      console.log(`${label} POST ${path} -> ${r.status} ${await r.text()}`);
    }
    await app.close();
  }
})();
