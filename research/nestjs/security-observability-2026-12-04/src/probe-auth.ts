// @nestjs/authentication: global guard, @Public(), password sign-up and sign-in with a session cookie, JWT access tokens.
// The JWT secret is random per run and never printed; cookie and token values are never printed either.
import 'reflect-metadata';
import { randomBytes, randomUUID } from 'node:crypto';
import { Body, Controller, Get, HttpCode, Injectable, Module, Post, UnauthorizedException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  AuthenticationModule, AuthenticationRegistry, CurrentUser, JwtBearerProvider, PasswordHasher, Public,
  SessionCookieProvider, SignInService, TokenService, type JwtClaims, type SessionRecord,
} from '@nestjs/authentication';
import { call, caseRun, show, versions } from './common.js';

interface User { id: string; email: string; }
@Injectable() class Users {
  private rows = new Map<string, User & { hash: string }>();
  add(email: string, hash: string) { const u = { id: randomUUID(), email, hash }; this.rows.set(u.id, u); return { id: u.id, email }; }
  byId(id: string) { const r = this.rows.get(id); return r ? { id: r.id, email: r.email } : null; }
  byEmail(email: string) { return [...this.rows.values()].find((r) => r.email === email) ?? null; }
}
@Injectable() class SessionAuth extends SessionCookieProvider<User> {
  constructor(private users: Users, registry: AuthenticationRegistry) { super(); registry.registerProvider(this); }
  validate(s: SessionRecord) { return this.users.byId(s.userId); }
}
@Injectable() class JwtAuth extends JwtBearerProvider<User> {
  constructor(private users: Users, registry: AuthenticationRegistry) { super({ realm: 'lab' }); registry.registerProvider(this, { order: 1 }); }
  validate({ sub }: JwtClaims) { return sub ? this.users.byId(sub) : null; }
}
@Public() @Controller('auth')
class AuthController {
  constructor(private users: Users, private hasher: PasswordHasher, private signIn: SignInService, private tokens: TokenService) {}
  @Post('sign-up') async signUp(@Body() b: { email: string; password: string }) {
    const u = this.users.add(b.email, await this.hasher.hash(b.password));
    await this.signIn.signIn(u.id, { method: 'password' });
    return u;
  }
  private async check(b: { email: string; password: string }) {
    const row = this.users.byEmail(b.email);
    if (!row || !(await this.hasher.verify(b.password, row.hash))) throw new UnauthorizedException('Invalid email or password');
    return row;
  }
  @Post('sign-in') @HttpCode(200) async in(@Body() b: { email: string; password: string }) {
    const row = await this.check(b);
    await this.signIn.signIn(row.id, { method: 'password' });
    return { ok: true };
  }
  @Post('token') @HttpCode(200) async token(@Body() b: { email: string; password: string }) {
    const row = await this.check(b);
    return this.tokens.issue(row.id, { method: 'password', claims: { amr: ['pwd'] } });
  }
}
@Controller() class AppController {
  @Get('me') me(@CurrentUser() user: User) { return user; }
  @Public() @Get('catalog') catalog() { return ['food']; }
}
const options = () => (({
  session: { absoluteTtl: '1h', idleTtl: '10m', cookie: { secure: false } },
  accessToken: { key: randomBytes(32).toString('base64'), issuer: 'https://lab.example.test', audience: 'lab', ttl: '5m' },
}) as const);
@Module({
  imports: [AuthenticationModule.forRootAsync({ useFactory: options })],
  controllers: [AuthController, AppController],
  providers: [Users, SessionAuth, JwtAuth],
})
class AppModule {}

const cookieOf = (r: Response) => (r.headers.get('set-cookie') ?? '').split(';')[0];
const cookieShape = (r: Response) => (r.headers.get('set-cookie') ?? '').replace(/=[^;]*/, '=<value>');
const json = { 'content-type': 'application/json' };

async function main() {
  versions('@nestjs/core', '@nestjs/authentication');
  if (process.argv[2] !== 'prod') await caseRun('1. Global guard, session sign-up and sign-in, JWT access token', async () => {
    const app = await NestFactory.create(AppModule, { logger: ['log', 'error', 'warn'] });
    await app.listen(0);
    const base = await app.getUrl();
    const anon = await call(base, 'GET', '/me', {}, 'no credentials');
    show('WWW-Authenticate', anon.headers.get('www-authenticate'));
    await call(base, 'GET', '/catalog', {}, '@Public() route');
    const creds = JSON.stringify({ email: 'ann@example.test', password: 'correct horse battery' });
    const up = await call(base, 'POST', '/auth/sign-up', { headers: json, body: creds }, 'sign-up');
    show('Set-Cookie (value hidden)', cookieShape(up));
    await call(base, 'GET', '/me', { headers: { cookie: cookieOf(up) } }, 'with the session cookie');
    await call(base, 'POST', '/auth/sign-in', { headers: json, body: JSON.stringify({ email: 'ann@example.test', password: 'wrong' }) }, 'sign-in, wrong password');
    await call(base, 'POST', '/auth/sign-in', { headers: { ...json, 'Sec-Fetch-Site': 'cross-site', Origin: 'https://evil.example.test' }, body: creds }, 'sign-in posted from another site');
    const ok = await call(base, 'POST', '/auth/sign-in', { headers: { ...json, cookie: cookieOf(up) }, body: creds }, 'sign-in sending the sign-up session cookie');
    show('new cookie differs from the sign-up cookie', cookieOf(ok) !== cookieOf(up));
    await call(base, 'GET', '/me', { headers: { cookie: cookieOf(up) } }, 'old session cookie after sign-in');
    const tr = await fetch(base + '/auth/token', { method: 'POST', headers: json, body: creds });
    const tok: any = await tr.json();
    show('POST /auth/token status and response keys', [tr.status, Object.keys(tok)]);
    const [h, p] = tok.accessToken.split('.').slice(0, 2).map((s: string) => JSON.parse(Buffer.from(s, 'base64url').toString()));
    show('access token header', h);
    show('access token claims (keys; exp - iat)', [Object.keys(p), p.exp - p.iat, p.iss, p.aud, p.amr]);
    await call(base, 'GET', '/me', { headers: { authorization: `Bearer ${tok.accessToken}` } }, 'with the bearer token');
    const bad = tok.accessToken.slice(0, -2) + (tok.accessToken.endsWith('AA') ? 'BB' : 'AA');
    await call(base, 'GET', '/me', { headers: { authorization: `Bearer ${bad}` } }, 'with a tampered token');
    await app.close();
  });
  if (process.argv[2] === 'prod') await caseRun(`2. NODE_ENV=${process.env.NODE_ENV} with no store registered, app.init()`, async () => {
    const app = await NestFactory.create(AppModule, { logger: false, abortOnError: false });
    await app.init();
    show('started', true);
    await app.close();
  });
}
main();
