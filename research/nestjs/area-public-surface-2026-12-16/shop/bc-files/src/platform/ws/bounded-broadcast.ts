import type { WebSocket } from 'ws';

export interface BroadcastResult {
  readonly sent: number;
  readonly dropped: number;
}

/**
 * Sends one text message to every open client. A client that already has more
 * than `maxBufferedBytes` waiting to be written is not sent more: it is closed
 * with code 1013 ("try again later"), so one slow reader cannot make the
 * process hold an unbounded queue for it.
 */
export function boundedBroadcast(clients: Iterable<WebSocket>, text: string, maxBufferedBytes: number): BroadcastResult {
  let sent = 0;
  let dropped = 0;
  for (const client of clients) {
    if (client.readyState !== client.OPEN) continue;
    if (client.bufferedAmount > maxBufferedBytes) {
      client.close(1013, 'too slow');
      dropped += 1;
      continue;
    }
    client.send(text);
    sent += 1;
  }
  return { sent, dropped };
}
