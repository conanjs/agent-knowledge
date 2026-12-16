import { createClient } from 'redis';

export async function connectRedis(url: string) {
  const client = createClient({ url });
  client.on('error', () => {}); // connection errors surface on the awaited commands
  await client.connect();
  return client;
}
export type Redis = Awaited<ReturnType<typeof connectRedis>>;

/** Publish for the outbox relay: one stream per topic, the payload as one field. */
export const streamPublisher = (redis: Redis) => async (topic: string, eventId: string, payload: string) => {
  await redis.xAdd(topic, '*', { event_id: eventId, payload });
};

export type Delivery = { id: string; eventId: string; payload: string; redelivered: boolean };

/**
 * Reads one stream as a member of a consumer group. First its own pending entries (ID "0"),
 * then new ones (ID ">"). An entry is acknowledged only after `handle` returned.
 */
export async function consumeGroup(
  redis: Redis,
  opts: { stream: string; group: string; consumer: string; blockMs: number; signal: AbortSignal },
  handle: (d: Delivery) => Promise<void>,
  hooks: { beforeAck?: (d: Delivery) => void } = {},
): Promise<void> {
  try {
    await redis.xGroupCreate(opts.stream, opts.group, '0', { MKSTREAM: true });
  } catch (err) {
    if (!String(err).includes('BUSYGROUP')) throw err;
  }
  let cursor: '0' | '>' = '0';
  while (!opts.signal.aborted) {
    const reply = (await redis.xReadGroup(opts.group, opts.consumer, { key: opts.stream, id: cursor }, {
      COUNT: 10,
      BLOCK: cursor === '>' ? opts.blockMs : undefined,
    })) as { messages: { id: string; message: Record<string, string> }[] }[] | null;
    const messages = reply?.[0]?.messages ?? [];
    if (cursor === '0' && messages.length === 0) {
      cursor = '>'; // nothing pending any more
      continue;
    }
    for (const m of messages) {
      const delivery = { id: m.id, eventId: m.message.event_id ?? '', payload: m.message.payload ?? '', redelivered: cursor === '0' };
      await handle(delivery);
      hooks.beforeAck?.(delivery);
      await redis.xAck(opts.stream, opts.group, m.id);
    }
  }
}
