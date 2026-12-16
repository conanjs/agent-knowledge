import { Module, ValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { DomainErrorFilter } from './domain-error.filter';

/** The request DTO rules every HTTP route of the program follows. */
export const validationPipeOptions = {
  whitelist: true, // only properties that carry a validation decorator are kept
  forbidNonWhitelisted: true, // any other property is a 400, not a silent drop
  transform: true, // the handler receives an instance of the DTO class
} as const;

/**
 * Global pipe and filter as providers. Because they are part of the module
 * graph, a test that builds the same root module gets them too.
 */
@Module({
  providers: [
    { provide: APP_PIPE, useFactory: () => new ValidationPipe(validationPipeOptions) },
    { provide: APP_FILTER, useClass: DomainErrorFilter },
  ],
})
export class HttpEdgeModule {}
