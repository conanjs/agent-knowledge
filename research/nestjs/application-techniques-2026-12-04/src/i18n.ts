import 'reflect-metadata';
import { Controller, Get, Injectable, Module, NotFoundException, Param, Query } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AcceptLanguageLocaleResolver, HeaderLocaleResolver, I18nModule, I18nService, JsonI18nLoader, QueryLocaleResolver } from '@nestjs/i18n';
import { CaptureLogger, header, section } from './util';

@Injectable()
class OrdersService {
  constructor(private readonly i18n: I18nService) {}
  confirm(id: string, count: number) {
    const items = this.i18n.t('orders.items' as any, { args: { count } });
    return this.i18n.t('orders.confirmed' as any, { args: { id, items } });
  }
}
@Controller('orders')
class OrdersController {
  constructor(private readonly svc: OrdersService, private readonly i18n: I18nService) {}
  @Get('confirm/:id') confirm(@Param('id') id: string, @Query('count') count: string) { return { message: this.svc.confirm(id, Number(count)) }; }
  @Get('missing/:id') missing(@Param('id') id: string) { throw new NotFoundException(this.i18n.t('orders.notFound' as any, { args: { id } })); }
}
@Module({
  imports: [I18nModule.forRoot({
    defaultLocale: 'en', supportedLocales: ['en', 'pl', 'de'], fallbacks: { 'de-AT': 'de' },
    loader: new JsonI18nLoader({ path: '/lab/i18n' }),
    resolvers: [new QueryLocaleResolver('lang'), new HeaderLocaleResolver('x-lang'), new AcceptLanguageLocaleResolver()],
  } as any)],
  providers: [OrdersService], controllers: [OrdersController],
})
class AppModule {}

async function get(base: string, path: string, headers: Record<string, string> = {}) {
  const res = await fetch(base + path, { headers });
  console.log(`GET ${path} ${JSON.stringify(headers)} -> ${res.status} content-language=${res.headers.get('content-language')} vary=${res.headers.get('vary')} ${await res.text()}`);
}
async function main() {
  header('i18n', ['@nestjs/i18n']);
  const app = await NestFactory.create(AppModule, { logger: new CaptureLogger() });
  await app.listen(0, '127.0.0.1');
  const base = await app.getUrl();
  section('Polish plural forms (count 1, 2, 5, 22, 25, 1.5)');
  for (const n of [1, 2, 5, 22, 25, 1.5]) await get(base, `/orders/confirm/7?count=${n}`, { 'accept-language': 'pl' });
  section('Accept-Language with q values and unsupported languages');
  await get(base, '/orders/confirm/7?count=2', { 'accept-language': 'fr-CH, fr;q=0.9, de;q=0.8' });
  await get(base, '/orders/confirm/7?count=2', { 'accept-language': 'fr-CH, fr;q=0.9' });
  await get(base, '/orders/confirm/7?count=2', { 'accept-language': 'de-AT' });
  section('resolver order: ?lang beats x-lang beats Accept-Language');
  await get(base, '/orders/confirm/7?count=1&lang=pl', { 'x-lang': 'de', 'accept-language': 'en' });
  await get(base, '/orders/confirm/7?count=1', { 'x-lang': 'de', 'accept-language': 'pl' });
  section('translated exception');
  await get(base, '/orders/missing/9', { 'accept-language': 'de' });
  await app.close();
}
main();
