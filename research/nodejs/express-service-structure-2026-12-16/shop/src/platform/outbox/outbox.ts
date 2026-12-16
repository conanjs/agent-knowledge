import type { Pool, Tx } from '../db/db.ts';

/** Writes one event row inside the caller's transaction. */
export async function record(tx: Tx, topic: string, eventId: string, payload: string): Promise<void> {
  await tx.query('INSERT INTO outbox (event_id, topic, payload) VALUES ($1, $2, $3)', [eventId, topic, payload]);
}

export type Publish = (topic: string, eventId: string, payload: string) => Promise<void>;

/**
 * Sends unsent rows and marks them, in one transaction. A crash after publish and before the
 * commit leaves the rows unsent, so the next run publishes them again: at least once.
 */
export async function relayOnce(pool: Pool, publish: Publish, hooks: { afterPublish?: () => void } = {}): Promise<number> {
  return pool.inTx(async (tx) => {
    const { rows } = await tx.query(
      'SELECT id, event_id, topic, payload FROM outbox WHERE sent_at IS NULL ORDER BY id LIMIT 50 FOR UPDATE SKIP LOCKED',
    );
    for (const row of rows) {
      await publish(row.topic, row.event_id, row.payload);
      hooks.afterPublish?.();
      await tx.query('UPDATE outbox SET sent_at = now() WHERE id = $1', [row.id]);
    }
    return rows.length;
  });
}
