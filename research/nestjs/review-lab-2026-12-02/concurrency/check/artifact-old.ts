import 'reflect-metadata';
import { AsyncLocalStorage } from 'node:async_hooks';
import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';

export const als = new AsyncLocalStorage<{ requestId: string }>();

@Module({})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // module-bound middleware: the store wraps the rest of the request
    consumer.apply((req, _res, next) => als.run({ requestId: String(req.headers['x-request-id']) }, () => next()))
            .forRoutes('*path');
  }
}
