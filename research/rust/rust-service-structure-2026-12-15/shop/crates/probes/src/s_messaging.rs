//! Messaging: the dual write, the transactional outbox, at-least-once delivery
//! and the idempotent consumer, and Redis Pub/Sub against Redis Streams.
use crate::common::{Proc, REDIS_URL, fresh_db, seed_items, stock_of, worker_vars};
use api::adapters::{InventoryStock, OutboxRecorder, to_wire};
use orders::{Announcer, EventRecorder, NewOrder, OrderPlaced, PlaceOrder};
use redisbus::Bus;
use sqlx::{PgConnection, PgPool};
use std::time::Duration;
use tokio::sync::Mutex;

struct Quiet;
impl Announcer for Quiet {
    fn announce(&self, _event: &OrderPlaced) {}
}

/// The lab's wrong adapter: "record the event" = publish it to the broker
/// right now. It ignores the connection, so it is outside the transaction.
struct DirectPublisher {
    bus: Mutex<Bus>,
    channel: String,
}

impl EventRecorder for DirectPublisher {
    async fn record(&self, _conn: &mut PgConnection, event: &OrderPlaced) -> Result<(), String> {
        let payload = to_wire(event).to_json();
        self.bus.lock().await.publish(&self.channel, &payload).await.map(|_| ()).map_err(|e| e.to_string())
    }
}

fn place_with<R: EventRecorder + Sync>(pool: &PgPool, recorder: R) -> PlaceOrder<InventoryStock, R, Quiet> {
    PlaceOrder {
        pool: pool.clone(),
        config: orders::Config { max_quantity: 100 },
        stock: InventoryStock,
        recorder,
        announcer: Quiet,
    }
}

async fn order_exists(pool: &PgPool, id: i64) -> bool {
    let mut conn = pool.acquire().await.expect("connection");
    orders::exists(&mut conn, id).await.expect("exists")
}

async fn outbox_counts(pool: &PgPool) -> String {
    let mut conn = pool.acquire().await.expect("connection");
    let (waiting, sent) = outbox::counts(&mut conn).await.expect("counts");
    format!("outbox rows: {waiting} waiting, {sent} sent")
}

async fn due(pool: &PgPool, customer: &str) -> i64 {
    let mut conn = pool.acquire().await.expect("connection");
    payments::amount_due(&mut conn, customer).await.expect("due")
}

pub async fn dual_write() {
    let pool = fresh_db("rsvc_dual", 5, 3_000).await;
    seed_items(&pool).await;
    let bus = Bus::connect(REDIS_URL).await.expect("redis (run scripts/infra_up.sh)");
    let channel = "rsvc.orders.direct";
    let mut listener = bus.subscribe(channel).await.expect("subscribe"); // stands for another service
    println!("stock A-1 = {}", stock_of(&pool, "A-1").await);

    println!("== A. dual write: the adapter publishes to Redis inside place(), before the commit");
    let uc = place_with(
        &pool,
        DirectPublisher {
            bus: Mutex::new(Bus::connect(REDIS_URL).await.expect("redis")),
            channel: channel.to_owned(),
        },
    );
    let r1 = uc.place(NewOrder::new(1, "ana", "A-1", 2).unwrap()).await.map(|o| o.id).map_err(|e| e.to_string());
    println!("   place(order 1, 2 x A-1) -> {r1:?}");
    println!("   listener received: {:?}", listener.next(500).await);
    let r2 = uc.place(NewOrder::new(2, "ana", "A-1", 9).unwrap()).await.map(|o| o.id).map_err(|e| e.to_string());
    println!("   place(order 2, 9 x A-1) -> {r2:?}");
    println!("   listener received: {:?}", listener.next(500).await);
    println!("   order 2 in the database: {}; stock A-1 = {}", order_exists(&pool, 2).await, stock_of(&pool, "A-1").await);
    println!("   => the listener was told about order 2, which does not exist");

    println!("== B. outbox: the adapter writes a row through the same transaction; nothing is published here");
    let uc = place_with(&pool, OutboxRecorder);
    let r3 = uc.place(NewOrder::new(3, "ana", "A-1", 9).unwrap()).await.map(|o| o.id).map_err(|e| e.to_string());
    println!("   place(order 3, 9 x A-1) -> {r3:?}");
    println!("   order 3 in the database: {}; {}", order_exists(&pool, 3).await, outbox_counts(&pool).await);
    let r4 = uc.place(NewOrder::new(4, "ana", "A-1", 1).unwrap()).await.map(|o| o.id).map_err(|e| e.to_string());
    println!("   place(order 4, 1 x A-1) -> {r4:?}");
    println!("   order 4 in the database: {}; {}", order_exists(&pool, 4).await, outbox_counts(&pool).await);
    println!("   listener received meanwhile: {:?}", listener.next(300).await);
}

async fn run_worker(args: &[&str], database: &str, stream: &str, extra: &[(&'static str, String)]) -> Option<i32> {
    let mut vars = worker_vars(database, stream);
    vars.extend(extra.iter().cloned());
    println!("   $ worker {}", args.join(" "));
    let mut p = Proc::spawn("worker", args, &vars);
    p.wait_exit(Duration::from_secs(20)).await
}

pub async fn outbox_and_idempotent_consumer() {
    let (database, stream) = ("rsvc_outbox", "rsvc.events");
    let pool = fresh_db(database, 5, 3_000).await;
    seed_items(&pool).await;
    let mut bus = Bus::connect(REDIS_URL).await.expect("redis (run scripts/infra_up.sh)");
    bus.delete_key(stream).await.expect("del");
    let uc = place_with(&pool, OutboxRecorder);

    println!("== 1. place order 1 (ana, 2 x A-1 at 1250): order row and outbox row in one transaction");
    println!(
        "   place -> {:?}",
        uc.place(NewOrder::new(1, "ana", "A-1", 2).unwrap()).await.map(|o| o.total_cents).map_err(|e| e.to_string())
    );
    println!("   {}; stream entries: {}", outbox_counts(&pool).await, bus.stream_len(stream).await.unwrap());

    println!("== 2. the relay publishes, then dies before it marks the row as sent");
    println!("   exit code {:?}", run_worker(&["relay-once", "--crash-after-publish"], database, stream, &[]).await);
    println!("   {}; stream entries: {}", outbox_counts(&pool).await, bus.stream_len(stream).await.unwrap());

    println!("== 3. the relay starts again: the row is still waiting, so it is published a second time");
    println!("   exit code {:?}", run_worker(&["relay-once"], database, stream, &[]).await);
    println!(
        "   {}; stream entries: {}  <- one event, delivered twice",
        outbox_counts(&pool).await,
        bus.stream_len(stream).await.unwrap()
    );

    println!("== 4. a consumer without a duplicate check (group 'naive') handles both entries");
    let naive = [("REDIS_GROUP", "naive".to_owned())];
    println!("   exit code {:?}", run_worker(&["consume-once", "--naive"], database, stream, &naive).await);
    println!("   ana owes {} cents (the order's total is 2500)", due(&pool, "ana").await);
    sqlx::query("DELETE FROM accounts").execute(&pool).await.expect("reset accounts");
    println!("   (the accounts table is emptied, so the next consumer starts from 0)");

    println!("== 5. the idempotent consumer (group 'payments') handles the same two entries");
    println!("   exit code {:?}", run_worker(&["consume-once"], database, stream, &[]).await);
    let seen: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM processed_events").fetch_one(&pool).await.unwrap();
    println!("   ana owes {} cents; processed_events rows: {seen}", due(&pool, "ana").await);

    println!("== 6. place order 2 (bob, 1 x B-2 at 400), relay it, then the consumer dies after its commit and before XACK");
    println!(
        "   place -> {:?}",
        uc.place(NewOrder::new(2, "bob", "B-2", 1).unwrap()).await.map(|o| o.total_cents).map_err(|e| e.to_string())
    );
    println!("   exit code {:?}", run_worker(&["relay-once"], database, stream, &[]).await);
    println!("   exit code {:?}", run_worker(&["consume-once", "--crash-before-ack"], database, stream, &[]).await);
    println!(
        "   bob owes {} cents; entries read and not acknowledged in group 'payments': {}",
        due(&pool, "bob").await,
        bus.pending_count(stream, "payments").await.unwrap()
    );

    println!("== 7. the consumer starts again: Redis hands it the unacknowledged entry once more");
    println!("   exit code {:?}", run_worker(&["consume-once"], database, stream, &[]).await);
    println!(
        "   bob owes {} cents; not acknowledged: {}",
        due(&pool, "bob").await,
        bus.pending_count(stream, "payments").await.unwrap()
    );
}

pub async fn redis_pubsub_vs_streams() {
    let mut bus = Bus::connect(REDIS_URL).await.expect("redis (run scripts/infra_up.sh)");

    println!("== A. Pub/Sub: 3 messages while no subscriber is connected, then 2 with one connected");
    let channel = "rsvc.pubsub.demo";
    for n in 1..=3 {
        println!("   PUBLISH m{n} -> delivered to {} subscriber(s)", bus.publish(channel, &format!("m{n}")).await.unwrap());
    }
    let mut sub = bus.subscribe(channel).await.expect("subscribe");
    for n in 4..=5 {
        println!("   PUBLISH m{n} -> delivered to {} subscriber(s)", bus.publish(channel, &format!("m{n}")).await.unwrap());
    }
    let mut got = Vec::new();
    while let Some(m) = sub.next(300).await {
        got.push(m);
    }
    println!("   the subscriber received {got:?}: {} of 5, {} lost", got.len(), 5 - got.len());

    println!("== B. Streams with a consumer group: 5 entries while no consumer is running");
    let (stream, group) = ("rsvc.stream.demo", "g1");
    bus.delete_key(stream).await.unwrap();
    for n in 1..=5 {
        bus.append(stream, &format!("m{n}")).await.unwrap();
    }
    bus.ensure_group(stream, group).await.unwrap();
    println!("   XLEN = {}", bus.stream_len(stream).await.unwrap());
    let batch = bus.read_new(stream, group, "worker-1", 10, 200).await.unwrap();
    println!("   worker-1 starts, XREADGROUP > : {:?}", batch.iter().map(|d| d.payload.as_str()).collect::<Vec<_>>());
    for d in &batch[..3] {
        bus.ack(stream, group, &d.id).await.unwrap();
    }
    println!("   worker-1 acknowledges m1..m3 and crashes; XPENDING count = {}", bus.pending_count(stream, group).await.unwrap());
    let other = bus.read_new(stream, group, "worker-2", 10, 200).await.unwrap();
    println!("   worker-2, XREADGROUP > : {} entries (the two are pending for worker-1, not new)", other.len());
    let again = bus.read_pending(stream, group, "worker-1", 10).await.unwrap();
    println!("   worker-1 restarts, XREADGROUP 0 : {:?}", again.iter().map(|d| d.payload.as_str()).collect::<Vec<_>>());
    for d in &again {
        bus.ack(stream, group, &d.id).await.unwrap();
    }
    println!(
        "   after acknowledging them: XPENDING count = {}, XLEN = {}",
        bus.pending_count(stream, group).await.unwrap(),
        bus.stream_len(stream).await.unwrap()
    );
}

/// The worker as a long-running process: relay loop, consumer loop, scheduled job, clean stop.
pub async fn worker_run() {
    let (database, stream) = ("rsvc_worker", "rsvc.events.run");
    let pool = fresh_db(database, 5, 3_000).await;
    seed_items(&pool).await;
    let mut bus = Bus::connect(REDIS_URL).await.expect("redis (run scripts/infra_up.sh)");
    bus.delete_key(stream).await.expect("del");
    let uc = place_with(&pool, OutboxRecorder);
    let mut vars = worker_vars(database, stream);
    vars.push(("WORKER_RELAY_EVERY_MS", "100".to_owned()));
    vars.push(("WORKER_JOB_EVERY_MS", "400".to_owned()));
    println!("== start `worker run` (relay every 100 ms, job every 400 ms), then place two orders");
    let mut worker = Proc::spawn("worker", &["run", "--stop-on-stdin"], &vars);
    tokio::time::sleep(Duration::from_millis(500)).await;
    for (id, customer, sku, qty) in [(1, "ana", "A-1", 4), (2, "bob", "B-2", 2)] {
        let got = uc.place(NewOrder::new(id, customer, sku, qty).unwrap()).await.map(|o| o.total_cents).map_err(|e| e.to_string());
        println!("place(order {id}) -> {got:?}");
    }
    tokio::time::sleep(Duration::from_millis(1_200)).await;
    println!(
        "== after 1.2 s: ana owes {}, bob owes {}; {}",
        due(&pool, "ana").await,
        due(&pool, "bob").await,
        outbox_counts(&pool).await
    );
    worker.stop().await;
    println!("== worker exit code: {:?}", worker.wait_exit(Duration::from_secs(10)).await);
}
