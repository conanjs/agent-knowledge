//! worker: the second binary of the same service. It wires other parts than
//! `api`: the outbox relay (an outbound adapter), the message consumer (an
//! inbound adapter that calls `payments`), and a scheduled job.
use envcfg::{ConfigErrors, Reader, Vars};
use eventwire::OrderPlacedV1;
use redisbus::Bus;
use sqlx::PgPool;

/// The worker's own section (prefix `WORKER_`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LoopConfig {
    pub relay_every_ms: u64,
    pub relay_batch: i64,
    pub job_every_ms: u64,
    pub consumer_name: String,
}

impl LoopConfig {
    pub fn load(r: &mut Reader<'_>) -> Option<Self> {
        let relay = r.or_default("WORKER_RELAY_EVERY_MS", 500_u64);
        r.check("WORKER_RELAY_EVERY_MS", relay.is_none_or(|n| n >= 10), "at least 10");
        let batch = r.or_default("WORKER_RELAY_BATCH", 50_i64);
        r.check("WORKER_RELAY_BATCH", batch.is_none_or(|n| (1..=1000).contains(&n)), "between 1 and 1000");
        let job = r.or_default("WORKER_JOB_EVERY_MS", 60_000_u64);
        r.check("WORKER_JOB_EVERY_MS", job.is_none_or(|n| n >= 10), "at least 10");
        let name = r.or_default("WORKER_CONSUMER_NAME", "worker-1".to_owned());
        Some(Self {
            relay_every_ms: relay?,
            relay_batch: batch?,
            job_every_ms: job?,
            consumer_name: name?,
        })
    }
}

/// The root configuration of the `worker` binary. Compare with
/// `api::config::AppConfig`: no HTTP, no orders, no payment provider; Redis instead.
#[derive(Debug, Clone)]
pub struct WorkerConfig {
    pub loops: LoopConfig,
    pub db: db::Config,
    pub redis: redisbus::Config,
    pub inventory: inventory::Config,
}

impl WorkerConfig {
    pub fn load(vars: &Vars) -> Result<Self, ConfigErrors> {
        let mut r = Reader::new(vars);
        let loops = LoopConfig::load(&mut r);
        let db = db::Config::load(&mut r);
        let redis = redisbus::Config::load(&mut r);
        let inventory = inventory::Config::load(&mut r);
        r.finish()?;
        let (Some(loops), Some(db), Some(redis), Some(inventory)) = (loops, db, redis, inventory) else {
            unreachable!("a section is None only after it recorded a problem")
        };
        Ok(Self { loops, db, redis, inventory })
    }
}

/// Lab switches: where to stop the process on purpose.
#[derive(Debug, Clone, Copy, Default)]
pub struct Crash {
    pub after_publish: bool,
    pub before_ack: bool,
}

// ---- outbound: the outbox relay ----------------------------------------------

/// Publishes the waiting outbox rows, oldest first, and marks each as sent.
/// Two steps on two systems: publish (Redis), then mark (PostgreSQL).
pub async fn relay_once(pool: &PgPool, bus: &mut Bus, cfg: &WorkerConfig, crash: Crash) -> Result<usize, String> {
    let mut conn = pool.acquire().await.map_err(|e| e.to_string())?;
    let rows = outbox::fetch_unsent(&mut conn, cfg.loops.relay_batch).await.map_err(|e| e.to_string())?;
    let mut published = 0;
    for row in rows {
        let entry = bus.append(&cfg.redis.stream, &row.payload).await.map_err(|e| e.to_string())?; // step 1: publish
        println!("relay: published {} to {} as entry {entry}", row.event_id, cfg.redis.stream);
        if crash.after_publish {
            println!("relay: CRASH now, before marking {} as sent", row.event_id);
            std::process::exit(86);
        }
        outbox::mark_sent(&mut conn, row.id).await.map_err(|e| e.to_string())?; // step 2: mark
        published += 1;
    }
    Ok(published)
}

// ---- inbound: the message consumer ---------------------------------------------

/// Reads up to `max` entries for this consumer: first the ones it read before
/// and never acknowledged, otherwise new ones. For each entry: decode the wire
/// event, call `payments` inside a transaction, commit, then acknowledge.
pub async fn consume_once(pool: &PgPool, bus: &mut Bus, cfg: &WorkerConfig, max: usize, block_ms: usize, naive: bool, crash: Crash) -> Result<usize, String> {
    let (stream, group, me) = (&cfg.redis.stream, &cfg.redis.group, &cfg.loops.consumer_name);
    bus.ensure_group(stream, group).await.map_err(|e| e.to_string())?;
    let mut batch = bus.read_pending(stream, group, me, max).await.map_err(|e| e.to_string())?;
    let again = !batch.is_empty();
    if batch.is_empty() {
        batch = bus.read_new(stream, group, me, max, block_ms).await.map_err(|e| e.to_string())?;
    }
    for delivery in &batch {
        let event = OrderPlacedV1::from_json(&delivery.payload)?; // wire DTO
        let mut tx = pool.begin().await.map_err(|e| e.to_string())?;
        let outcome = if naive {
            payments::add_amount_due(&mut tx, &event.customer, event.total_cents).await.map_err(|e| e.to_string())?;
            "applied without a duplicate check"
        } else {
            match payments::apply_order_placed(&mut tx, group, &event.event_id, &event.customer, event.total_cents)
                .await
                .map_err(|e| e.to_string())?
            {
                payments::Applied::Applied => "applied",
                payments::Applied::Duplicate => "duplicate, skipped",
            }
        };
        tx.commit().await.map_err(|e| e.to_string())?; // step 1: the database commit
        println!(
            "consumer[{group}/{me}]: entry {} ({}{}): {outcome}",
            delivery.id,
            event.event_id,
            if again { ", delivered again" } else { "" }
        );
        if crash.before_ack {
            println!("consumer[{group}/{me}]: CRASH now, after the commit and before XACK of {}", delivery.id);
            std::process::exit(87);
        }
        bus.ack(stream, group, &delivery.id).await.map_err(|e| e.to_string())?; // step 2: the acknowledgement
    }
    Ok(batch.len())
}

// ---- scheduled job ---------------------------------------------------------------

pub async fn low_stock_job(pool: &PgPool, cfg: &WorkerConfig) -> Result<i64, String> {
    let mut conn = pool.acquire().await.map_err(|e| e.to_string())?;
    inventory::count_low_stock(&mut conn, &cfg.inventory).await.map_err(|e| e.to_string())
}
