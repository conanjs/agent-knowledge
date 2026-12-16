import type { NestExpressApplication } from '@nestjs/platform-express';
import { WsAdapter } from '@nestjs/platform-ws';
import { HttpConfig } from '@shop/platform/http';

/**
 * What the API program sets on the application object and cannot register as
 * a provider. main.ts and the end-to-end tests both call it, so a test runs
 * the same application as production.
 */
export function setUpApi(app: NestExpressApplication): void {
  const http = app.get(HttpConfig);
  app.useBodyParser('json', { limit: http.bodyLimitBytes });
  app.useWebSocketAdapter(new WsAdapter(app, { gracefulShutdown: true, gracePeriod: 2_000 }));
  app.enableShutdownHooks();
}
