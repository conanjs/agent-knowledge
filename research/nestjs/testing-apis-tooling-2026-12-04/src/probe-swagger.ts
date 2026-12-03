import 'reflect-metadata';
import { Body, Controller, Get, Module, Param, Post } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ApiProperty, ApiResponse, DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { caseRun, show, versions } from './common.js';

class CreateCatDto {
  @ApiProperty({ example: 'Tom' }) name: string;
  @ApiProperty({ required: false, minimum: 0 }) age?: number;
  breed: string;                       // no decorator, and no CLI plugin in this build
}
class Cat extends CreateCatDto { @ApiProperty() id: number; }

@Controller('cats')
class CatsController {
  @Post() create(@Body() dto: CreateCatDto) { return dto; }
  @Get(':id') @ApiResponse({ status: 200, type: Cat }) findOne(@Param('id') id: string) { return { id }; }
}
@Module({ controllers: [CatsController] }) class AppModule {}

async function main() {
  versions('@nestjs/core', '@nestjs/swagger');
  const app = await NestFactory.create(AppModule, { logger: false });
  const config = new DocumentBuilder().setTitle('Cats').setVersion('1.0').addBearerAuth().build();
  const doc = SwaggerModule.createDocument(app, config);
  await caseRun('1 document generated from decorators', async () => {
    show('openapi', doc.openapi);
    show('paths', Object.fromEntries(Object.entries(doc.paths).map(([p, ops]) => [p, Object.keys(ops as object)])));
    show('POST /cats requestBody', (doc.paths['/cats'] as any).post.requestBody);
    show('GET /cats/{id} parameters', (doc.paths['/cats/{id}'] as any).get.parameters);
    show('schemas.CreateCatDto', doc.components?.schemas?.CreateCatDto);
    show('schemas.Cat', doc.components?.schemas?.Cat);
    show('securitySchemes', doc.components?.securitySchemes);
  });
  await caseRun('2 setup() serves UI, JSON and YAML', async () => {
    SwaggerModule.setup('api', app, () => doc);
    await app.listen(0);
    const base = await app.getUrl();
    for (const p of ['/api', '/api-json', '/api-yaml']) {
      const r = await fetch(base + p);
      console.log(`GET ${p} -> ${r.status} ${r.headers.get('content-type')} ${(await r.text()).slice(0, 60).replace(/\n/g, ' ')}`);
    }
  });
  await app.close();
}
main();
