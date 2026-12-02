import 'reflect-metadata';
import {
  Body, ConflictException, Controller, Get, Module, Param, ParseIntPipe, PipeTransform, Post, Query,
  StandardSchemaValidationPipe, ValidationPipe,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Type } from 'class-transformer';
import { IsInt, IsString, Min, ValidateNested } from 'class-validator';
import { z } from 'zod';

class LineDto { @IsString() sku: string; @IsInt() @Min(1) qty: number; }
class CreateOrderDto {
  @IsString() customer: string;
  @ValidateNested({ each: true }) @Type(() => LineDto) lines: LineDto[];
}
class NoNestedDto { @IsString() customer: string; lines: LineDto[]; }
class PageQuery { @IsInt() @Min(1) page: number; }
interface OrderShape { customer: string }

const zodSchema = z.object({
  customer: z.string(),
  lines: z.array(z.object({ sku: z.string(), qty: z.number().int().positive() })),
});

@Controller()
class OrdersController {
  @Post('orders') create(@Body() dto: CreateOrderDto) { return { isDto: dto instanceof CreateOrderDto, dto }; }
  @Post('nonested') nonested(@Body() dto: NoNestedDto) { return { dto }; }
  @Post('iface') iface(@Body() body: OrderShape) { return { body }; }
  @Get('primitive/:id') prim(@Param('id') id: number) { return { id, type: typeof id }; }
  @Get('orders') list(@Query() q: PageQuery) { return { page: q.page, type: typeof q.page }; }
  @Post('zod') zod(@Body({ schema: zodSchema }) body: any) { return { body }; }
  @Get('parse/:id') parse(@Param('id', ParseIntPipe) id: number) { return { id }; }
  @Post('conflict') conflict() { throw new ConflictException('Order already submitted', { errorCode: 'ORDER_ALREADY_SUBMITTED', cause: new Error('dup key') }); }
  @Post('boom') boom() { throw new Error('database password is hunter2'); }
}
@Module({ controllers: [OrdersController] }) class AppModule {}

const bad = { customer: 7, lines: [{ sku: 'A', qty: 0 }] };
const good = { customer: 'c1', lines: [{ sku: 'A', qty: 2 }], isAdmin: true };

async function run(label: string, pipe: PipeTransform | null, reqs: [string, string, any?][]) {
  const app = await NestFactory.create(AppModule, { logger: false });
  if (pipe) app.useGlobalPipes(pipe);
  await app.listen(0, '127.0.0.1');
  const url = await app.getUrl();
  console.log(`\n=== pipe: ${label}`);
  for (const [method, path, body] of reqs) {
    const r = await fetch(`${url}${path}`, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    console.log(`${method} ${path}${body ? ' ' + JSON.stringify(body) : ''} -> ${r.status} ${await r.text()}`);
  }
  await app.close();
}

async function main() {
  const v = (p: string) => require(`${p}/package.json`).version;
  console.log(`node ${process.version} common ${v('@nestjs/common')} class-validator ${v('class-validator')} class-transformer ${v('class-transformer')} zod ${v('zod')}`);
  await run('none', null, [
    ['POST', '/orders', bad], ['GET', '/primitive/7'], ['GET', '/parse/abc'],
    ['POST', '/conflict'], ['POST', '/boom'],
  ]);
  await run('ValidationPipe()', new ValidationPipe(), [['POST', '/orders', bad], ['POST', '/orders', good], ['POST', '/iface', { customer: 7, x: 1 }]]);
  await run('{ whitelist: true, transform: true }', new ValidationPipe({ whitelist: true, transform: true }), [
    ['POST', '/orders', good], ['GET', '/primitive/7'], ['GET', '/orders?page=2'],
    ['POST', '/iface', { customer: 7, x: 1 }], ['POST', '/nonested', bad],
  ]);
  await run('{ transform: true, transformOptions: { enableImplicitConversion: true } }',
    new ValidationPipe({ transform: true, transformOptions: { enableImplicitConversion: true } }),
    [['GET', '/orders?page=2'], ['GET', '/orders?page=abc']]);
  await run('{ whitelist: true, forbidNonWhitelisted: true }', new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }), [['POST', '/orders', good]]);
  await run("{ errorFormat: 'grouped' }", new ValidationPipe({ errorFormat: 'grouped' }), [['POST', '/orders', bad]]);
  await run('StandardSchemaValidationPipe()', new StandardSchemaValidationPipe(), [['POST', '/zod', good], ['POST', '/zod', bad]]);
}
main();
