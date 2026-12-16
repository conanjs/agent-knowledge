import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer } from 'ws';
import type { WebSocket } from 'ws';

export type HubOptions = {
  /** A client with more than this many bytes queued is disconnected. Infinity = never (the naive hub). */
  maxBufferedBytes: number;
};

/** The set of open WebSocket connections. It knows nothing about orders. */
export function createHub(options: HubOptions) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  const stats = { broadcasts: 0, dropped: 0, droppedAtBroadcast: 0 };

  return {
    stats,
    clients: wss.clients as Set<WebSocket>,
    /** Registers the hub for `GET path` upgrades of an HTTP server. */
    attach(server: Server, path: string): void {
      server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
        if (req.url !== path) return socket.destroy();
        wss.handleUpgrade(req, socket, head, (ws) => {
          ws.on('message', () => ws.close(1008, 'send-only endpoint'));
        });
      });
    },
    /** Never waits for a client: send() queues, and a client whose queue is too long is cut off. */
    broadcast(message: string): void {
      stats.broadcasts++;
      for (const ws of wss.clients) {
        if (ws.readyState !== ws.OPEN) continue;
        if (ws.bufferedAmount > options.maxBufferedBytes) {
          ws.terminate();
          stats.dropped++;
          stats.droppedAtBroadcast ||= stats.broadcasts;
          continue;
        }
        ws.send(message);
      }
    },
    /** Closes every connection with 1001 (going away); the HTTP server cannot finish closing before this. */
    async shutdown(graceMs = 1000): Promise<void> {
      const open = [...wss.clients];
      await Promise.all(
        open.map(
          (ws) =>
            new Promise<void>((resolve) => {
              const timer = setTimeout(() => ws.terminate(), graceMs);
              ws.once('close', () => (clearTimeout(timer), resolve()));
              ws.close(1001, 'server shutting down');
            }),
        ),
      );
      wss.close();
    },
  };
}
export type Hub = ReturnType<typeof createHub>;
