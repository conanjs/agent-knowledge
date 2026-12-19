// @nestjs/authentication 1.0.0 (NestJS 12.6.3) behind `next dev` 16.5.2, which rewrites /api/:path* on
// http://localhost:3000 to the API on http://localhost:4000/api/:path*. Session-cookie writes sent through the rewrite
// with an Origin header (and no Sec-Fetch-Site), with and without the web origin in session.trustedOrigins.
require('reflect-metadata');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { Controller, Get, HttpCode, Injectable, Module, Patch, Post, Req } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const { AuthenticationModule, AuthenticationRegistry, CurrentUser, Public, SessionCookieProvider, SignInService } = require('@nestjs/authentication');
const v = (p) => require(`/node_modules/${p}/package.json`).version;
console.log(`@nestjs/authentication ${v('@nestjs/authentication')}, @nestjs/core ${v('@nestjs/core')}, next ${v('next')}, node ${process.version}`);

// Nest's decorators, applied by hand (no TypeScript compiler in the image).
const method = (cls, key, decorators) => Reflect.decorate(decorators, cls.prototype, key, Object.getOwnPropertyDescriptor(cls.prototype, key));
class SessionAuth extends SessionCookieProvider {
  constructor(registry) { super(); registry.registerProvider(this); }
  validate(session) { return { id: session.userId }; }
}
Reflect.defineMetadata('design:paramtypes', [AuthenticationRegistry], SessionAuth);
Reflect.decorate([Injectable()], SessionAuth);
class AuthController {
  constructor(signIn) { this.signIn = signIn; }
  async in() { await this.signIn.signIn('user-1', { method: 'password' }); return { ok: true }; }
  headers(req) { return { host: req.headers.host ?? 'none', xForwardedHost: req.headers['x-forwarded-host'] ?? 'none', secFetchSite: req.headers['sec-fetch-site'] ?? 'none' }; }
}
Reflect.defineMetadata('design:paramtypes', [SignInService], AuthController);
method(AuthController, 'in', [Post('sign-in'), HttpCode(200)]);
Req()(AuthController.prototype, 'headers', 0);
method(AuthController, 'headers', [Get('headers')]);
Reflect.decorate([Public(), Controller('auth')], AuthController);
class UsersController { me(user) { return { id: user.id }; } }
CurrentUser()(UsersController.prototype, 'me', 0);
method(UsersController, 'me', [Patch('me')]);
Reflect.decorate([Controller('users')], UsersController);
const appModule = (trustedOrigins) => {
  class AppModule {}
  Reflect.decorate([Module({
    imports: [AuthenticationModule.forRoot({ session: { absoluteTtl: '1h', idleTtl: '10m', cookie: { secure: false }, ...(trustedOrigins && { trustedOrigins }) } })],
    controllers: [AuthController, UsersController], providers: [SessionAuth],
  })], AppModule);
  return AppModule;
};

// The web app: the rewrite and a root layout. Turbopack resolves only under its root, so the root is / (node_modules is a link).
const web = '/tmp/web';
fs.mkdirSync(path.join(web, 'app'), { recursive: true });
fs.symlinkSync('/opt/kb/node_modules', path.join(web, 'node_modules'));
fs.writeFileSync(path.join(web, 'next.config.js'), "module.exports = { turbopack: { root: '/' },\n  async rewrites() { return [{ source: '/api/:path*', destination: 'http://localhost:4000/api/:path*' }] } }\n");
fs.writeFileSync(path.join(web, 'app/layout.js'), 'export default function RootLayout({ children }) { return <html><body>{children}</body></html> }\n');

const send = async (method, p, headers) => {
  const r = await fetch(`http://localhost:3000${p}`, { method, headers });
  return { status: r.status, cookie: (r.headers.get('set-cookie') ?? '').split(';')[0] };
};
(async () => {
  let log = '';
  const next = spawn(process.execPath, ['/opt/kb/node_modules/next/dist/bin/next', 'dev', '-p', '3000'], { cwd: web });
  next.stdout.on('data', (d) => { log += d; }); next.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 300 && !/Ready/.test(log); i++) await new Promise((r) => setTimeout(r, 100));
  let saw = 'nothing';
  const results = [];
  for (const trusted of [['http://localhost:3000'], null]) {
    const api = await NestFactory.create(appModule(trusted), { logger: ['error'] });
    api.setGlobalPrefix('api');
    await api.listen(4000);
    if (trusted) {
      // The same client sends every request below; this one asks the API which headers arrived through the rewrite.
      const h = await (await fetch('http://localhost:3000/api/auth/headers')).json();
      console.log(`headers the API saw through the rewrite: ${JSON.stringify(h)}`);
      saw = `Host ${h.host}, x-forwarded-host ${h.xForwardedHost}, Sec-Fetch-Site ${h.secFetchSite}`;
    }
    const signIn = await send('POST', '/api/auth/sign-in', { Origin: 'http://localhost:3000' });
    // When that sign-in is refused, sign in as a client with no Origin (such as curl) to get a session cookie.
    const { cookie } = signIn.cookie ? signIn : await send('POST', '/api/auth/sign-in', {});
    const plain = await send('PATCH', '/api/users/me', { cookie });
    const own = await send('PATCH', '/api/users/me', { cookie, Origin: 'http://localhost:3000' });
    const evil = await send('PATCH', '/api/users/me', { cookie, Origin: 'http://evil.example' });
    console.log(`${trusted ? `trustedOrigins ${JSON.stringify(trusted)}` : 'no trustedOrigins'}: session cookie name ${cookie.split('=')[0] || 'none'}`);
    results.push(`${trusted ? 'with' : 'without'} the entry: sign-in ${signIn.status}, PATCH with no Origin ${plain.status}, from localhost:3000 ${own.status}, from evil.example ${evil.status}`);
    await api.close();
  }
  next.kill();
  console.log(`result: through the rewrite the API saw ${saw}; ${results.join('; ')}`);
})();
