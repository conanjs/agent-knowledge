// T-200 L7 case E2: ClassSerializerInterceptor on class instances nested in plain objects and arrays.
// Same UserEntity and row as the original probe (../src/interceptors-serialization.ts): @Exclude() password, @Expose() get label().
// Each route returns one shape; the output line shows whether "password" left the server.
import 'reflect-metadata';
import { ClassSerializerInterceptor, Controller, Get, Module, SerializeOptions, UseInterceptors } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Exclude, Expose } from 'class-transformer';
import { call, CaptureLogger, header, section } from './util';

class UserEntity {
  id: number; email: string;
  @Exclude() password: string;
  @Expose() get label() { return `user-${this.id}`; }
  constructor(p: Partial<UserEntity>) { Object.assign(this, p); }
}
const row = { id: 1, email: 'a@example.test', password: 'secret-hash' };
const row2 = { ...row, id: 2 };

@Controller('s')
@UseInterceptors(ClassSerializerInterceptor)
class SerializerController {
  // controls, as in the original probe
  @Get('instance') instance() { return new UserEntity(row); }
  @Get('plain') plain() { return { ...row }; }
  @Get('wrapped') wrapped() { return { user: new UserEntity(row) }; }
  // E2 shapes
  @Get('array-of-instances') arrayOfInstances() { return [new UserEntity(row), new UserEntity(row2)]; }
  @Get('items') items() { return { items: [new UserEntity(row), new UserEntity(row2)] }; }
  @Get('nested-2') nested2() { return { a: { b: new UserEntity(row) } }; }
  @Get('nested-3') nested3() { return { a: { b: { c: new UserEntity(row) } } }; }
  @Get('mixed-array') mixedArray() { return [new UserEntity(row), { ...row2 }]; }
  @Get('mixed-items') mixedItems() { return { items: [new UserEntity(row), { ...row2 }], total: 2 }; }
  @Get('array-in-array') arrayInArray() { return { pages: [[new UserEntity(row)], [{ ...row2 }]] }; }
  // the same mixed shapes with @SerializeOptions({ type: UserEntity })
  @Get('typed-mixed-array') @SerializeOptions({ type: UserEntity }) typedMixedArray() { return [new UserEntity(row), { ...row2 }]; }
  @Get('typed-mixed-items') @SerializeOptions({ type: UserEntity }) typedMixedItems() { return { items: [new UserEntity(row), { ...row2 }], total: 2 }; }
}

@Module({ controllers: [SerializerController] })
class AppModule {}

async function main() {
  header('e2-serializer-nested', ['@nestjs/common', '@nestjs/core', 'class-transformer']);
  const app = await NestFactory.create(AppModule, { logger: new CaptureLogger() });
  await app.listen(0);
  const base = await app.getUrl();
  const leak = (t: string) => `password in body: ${(t.match(/"password"/g) ?? []).length} time(s)`;
  section('controls (original probe shapes)');
  for (const p of ['instance', 'plain', 'wrapped']) { const r = await call(base, 'GET', `/s/${p}`); console.log(`  ${leak(r.text)}`); }
  section('E2: instances inside arrays and nested plain objects');
  for (const p of ['array-of-instances', 'items', 'nested-2', 'nested-3']) { const r = await call(base, 'GET', `/s/${p}`); console.log(`  ${leak(r.text)}`); }
  section('E2: mixed arrays (one instance, one plain object with the same fields)');
  for (const p of ['mixed-array', 'mixed-items', 'array-in-array']) { const r = await call(base, 'GET', `/s/${p}`); console.log(`  ${leak(r.text)}`); }
  section('E2: mixed shapes with @SerializeOptions({ type: UserEntity })');
  for (const p of ['typed-mixed-array', 'typed-mixed-items']) { const r = await call(base, 'GET', `/s/${p}`); console.log(`  ${leak(r.text)}`); }
  await app.close();
}
main();
