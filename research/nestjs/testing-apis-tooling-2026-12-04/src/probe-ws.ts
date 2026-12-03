import 'reflect-metadata';
import { Module, UseGuards, CanActivate, ExecutionContext } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConnectedSocket, MessageBody, SubscribeMessage, WebSocketGateway, WsException } from '@nestjs/websockets';
import type { WsResponse } from '@nestjs/websockets';
import { io } from 'socket.io-client';
import { caseRun, show, versions } from './common.js';

class TokenGuard implements CanActivate {
  canActivate(ctx: ExecutionContext) { return ctx.switchToWs().getClient().handshake.auth?.token === 'ok'; }
}

@WebSocketGateway()
class EventsGateway {
  @SubscribeMessage('echo') echo(@MessageBody() data: unknown) { return { echoed: data }; }
  @SubscribeMessage('emit') emit(@MessageBody() data: unknown): WsResponse<unknown> { return { event: 'reply', data }; }
  @SubscribeMessage('fail') fail() { throw new WsException('bad cat'); }
  @SubscribeMessage('crash') crash() { throw new Error('boom'); }
  @UseGuards(TokenGuard) @SubscribeMessage('secret') secret() { return 'the secret'; }
  @SubscribeMessage('who') who(@ConnectedSocket() s: any) { return { id: typeof s.id }; }
}
@Module({ providers: [EventsGateway] }) class AppModule {}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function main() {
  versions('@nestjs/websockets', '@nestjs/platform-socket.io', 'socket.io-client');
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0);
  const url = (await app.getUrl()).replace('[::1]', '127.0.0.1');
  const client = io(url, { transports: ['websocket'], auth: { token: 'nope' } });
  const events: string[] = [];
  client.onAny((ev, payload) => events.push(`${ev} ${JSON.stringify(payload)}`));
  await new Promise<void>((r) => client.on('connect', () => r()));
  await caseRun('1 gateway on the HTTP port, return value is the ack', async () => {
    show('echo ack', await client.timeout(1000).emitWithAck('echo', { n: 1 }));
    show('who ack', await client.timeout(1000).emitWithAck('who', {}));
  });
  await caseRun('2 WsResponse { event, data } is emitted as an event', async () => {
    client.emit('emit', { n: 2 }); await wait(200); show('events', events.splice(0));
  });
  await caseRun('3 WsException and a plain Error', async () => {
    client.emit('fail', {}); client.emit('crash', {}); await wait(200); show('events', events.splice(0));
  });
  await caseRun('4 guard returning false', async () => {
    client.emit('secret', {}); await wait(200); show('events', events.splice(0));
    const ok = io(url, { transports: ['websocket'], auth: { token: 'ok' } });
    show('with token ack', await ok.timeout(1000).emitWithAck('secret', {}));
    ok.close();
  });
  client.close();
  await app.close();
}
main();
