import 'reflect-metadata';
import { ConsoleLogger } from '@nestjs/common';
import { header, section } from './util';

class Money { constructor(readonly amount: number) {} }

function cases(logger: ConsoleLogger) {
  logger.log('User created', { userId: 1, email: 'foo@example.test' });
  logger.log('Request handled', { method: 'GET' }, { path: '/api', duration: 42 });
  logger.log('Class instance param', new Money(5));
  logger.log('Array param', [1, 2]);
  logger.log('With context', { orderId: 'o1' }, 'OrdersService');
  logger.warn('Signed in', { userId: 1, password: 'secret', headers: { authorization: 'Bearer abc' } });
}

header('logger', ['@nestjs/common']);
section("text, defaults (colors: false, context 'UserService')");
cases(new ConsoleLogger('UserService', { colors: false, timestamp: false }));
section('text, structuredParams: false');
cases(new ConsoleLogger('UserService', { colors: false, structuredParams: false }));
section('json: true');
cases(new ConsoleLogger('UserService', { json: true }));
section('json: true, flattenParams: true');
cases(new ConsoleLogger('UserService', { json: true, flattenParams: true }));
section("json: true, redact: ['password', 'authorization']");
cases(new ConsoleLogger('UserService', { json: true, redact: ['password', 'authorization'] }));
