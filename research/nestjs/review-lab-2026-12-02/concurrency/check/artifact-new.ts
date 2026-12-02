import 'reflect-metadata';
import { AsyncLocalStorage } from 'node:async_hooks';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';

export const als = new AsyncLocalStorage<{ requestId: string }>();

@Module({})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // module-bound middleware: the store wraps the rest of the request
    consumer.apply((req: IncomingMessage, _res: ServerResponse, next: () => void) =>
              als.run({ requestId: String(req.headers['x-request-id']) }, () => next()))
            .forRoutes('{*path}');
  }
}
