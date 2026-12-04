import 'reflect-metadata';
import {
  applyDecorators, Body, CanActivate, Controller, createParamDecorator, ExecutionContext, Get, Injectable,
  MiddlewareConsumer, Module, NestModule, Post, SetMetadata, UseGuards, ValidationPipe,
} from '@nestjs/common';
import { NestFactory, Reflector } from '@nestjs/core';
import { IsEmail } from 'class-validator';
import { call, header, section } from './util';

export const Roles = Reflector.createDecorator<string[]>();

@Injectable()
class InspectGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  canActivate(ctx: ExecutionContext) {
    const targets = [ctx.getHandler(), ctx.getClass()];
    console.log(`guard: type=${ctx.getType()} class=${ctx.getClass().name} handler=${ctx.getHandler().name} ` +
      `get(handler)=${JSON.stringify(this.reflector.get(Roles, ctx.getHandler()))} ` +
      `getAllAndOverride=${JSON.stringify(this.reflector.getAllAndOverride(Roles, targets))} ` +
      `getAllAndMerge=${JSON.stringify(this.reflector.getAllAndMerge(Roles, targets))} ` +
      `rawKey=${JSON.stringify(this.reflector.get('legacy-roles', ctx.getHandler()))} ` +
      `argsLength=${ctx.getArgs().length}`);
    return true;
  }
}

@Injectable()
class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}
  canActivate(ctx: ExecutionContext) {
    const required = this.reflector.get<string[]>('auth-roles', ctx.getHandler()) ?? [];
    const user = ctx.switchToHttp().getRequest().user;
    return required.every((r) => user.roles.includes(r));
  }
}
function Auth(...roles: string[]) { return applyDecorators(SetMetadata('auth-roles', roles), UseGuards(RolesGuard)); }

export const User = createParamDecorator((data: string | undefined, ctx: ExecutionContext) => {
  const user = ctx.switchToHttp().getRequest().user;
  return data ? user?.[data] : user;
});
export const RawBody = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest().body);

class EmailDto { @IsEmail() email: string; }

@Controller('ctx')
@Roles(['user'])
@UseGuards(InspectGuard)
class CtxController {
  @Get('admin') @Roles(['admin']) admin() { return 'admin'; }
  @Get('plain') plain() { return 'plain'; }
  @Get('legacy') @SetMetadata('legacy-roles', ['ops']) legacy() { return 'legacy'; }
}

@Controller('deco')
class DecoController {
  @Get('me') me(@User() user: unknown, @User('email') email: string) { return { user, email }; }
  @Get('ops') @Auth('ops') ops() { return 'ops ok'; }
  @Get('reader') @Auth('reader') reader() { return 'reader ok'; }
  @Post('custom') custom(@RawBody() dto: EmailDto) { return { received: dto, isDto: dto instanceof EmailDto }; }
  @Post('custom-validated') customValidated(@RawBody(new ValidationPipe({ validateCustomDecorators: true })) dto: EmailDto) { return { received: dto }; }
  @Post('builtin') builtin(@Body() dto: EmailDto) { return { received: dto }; }
}

@Module({ controllers: [CtxController, DecoController], providers: [InspectGuard, RolesGuard] })
class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply((req: any, _res: any, next: () => void) => { req.user = { id: 7, email: 'a@example.test', roles: ['reader'] }; next(); }).forRoutes('*');
  }
}

async function main() {
  header('context-decorators', ['@nestjs/core', 'class-validator']);
  const app = await NestFactory.create(AppModule, { logger: false });
  app.useGlobalPipes(new ValidationPipe());
  await app.listen(0);
  const base = await app.getUrl();
  section('Reflector on handler and class metadata');
  await call(base, 'GET', '/ctx/admin');
  await call(base, 'GET', '/ctx/plain');
  await call(base, 'GET', '/ctx/legacy');
  section('createParamDecorator with and without data');
  await call(base, 'GET', '/deco/me');
  section('applyDecorators(SetMetadata, UseGuards)');
  await call(base, 'GET', '/deco/ops');
  await call(base, 'GET', '/deco/reader');
  section('global ValidationPipe and a custom param decorator');
  await call(base, 'POST', '/deco/builtin', { email: 'not-an-email' });
  await call(base, 'POST', '/deco/custom', { email: 'not-an-email' });
  await call(base, 'POST', '/deco/custom-validated', { email: 'not-an-email' });
  await app.close();
}
main();
