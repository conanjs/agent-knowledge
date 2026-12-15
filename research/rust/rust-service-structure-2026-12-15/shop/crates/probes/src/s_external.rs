//! External API: `payments` calls a provider through the `acmepay` adapter.
use crate::common::{MOCK_ADDR, Proc, api_vars, fresh_db, order_json, seed_items, show, wait_ready};
use crate::mock;
use envcfg::Secret;
use std::sync::atomic::Ordering;
use std::time::{Duration, Instant};

fn client(base: &str, timeout_ms: u64, send_key: bool) -> acmepay::Client {
    let cfg = acmepay::Config {
        base_url: base.to_owned(),
        api_key: Secret::new("sk_test_lab_0123456789"),
        timeout_ms,
        send_idempotency_key: send_key,
    };
    acmepay::Client::new(cfg).expect("client")
}

pub async fn run() {
    let provider = mock::start(MOCK_ADDR).await;
    let base = format!("http://{MOCK_ADDR}");
    let two = payments::Config { charge_attempts: 2 };

    println!("== 1. the provider answers: domain request -> provider JSON -> domain receipt");
    provider.reset(0, 0);
    println!("   charge_order(order 1, 2500 cents) -> {:?}", payments::charge_order(&client(&base, 500, true), &two, 1, 2_500).await);
    println!(
        "   {}; calls carrying 'Authorization: Bearer ...': {}",
        provider.stats(),
        provider.calls_with_bearer.load(Ordering::SeqCst)
    );

    println!("== 2. the provider declines (HTTP 402 with its own error JSON): mapped to the domain's error, not retried");
    provider.reset(0, 0);
    println!(
        "   charge_order(order 2, 66600 cents) -> {:?}",
        payments::charge_order(&client(&base, 500, true), &two, 2, 66_600).await
    );
    println!("   {}", provider.stats());

    println!("== 3. the first answer is late (provider needs 1500 ms, client timeout 300 ms), retry WITH the Idempotency-Key header");
    provider.reset(1, 1_500);
    let t = Instant::now();
    println!(
        "   charge_order(order 3, 1250 cents) -> {:?} in {} ms",
        payments::charge_order(&client(&base, 300, true), &two, 3, 1_250).await,
        t.elapsed().as_millis()
    );
    println!("   {}", provider.stats());

    println!("== 4. the same, retry WITHOUT the header (ACMEPAY_SEND_IDEMPOTENCY_KEY=false)");
    provider.reset(1, 1_500);
    let t = Instant::now();
    println!(
        "   charge_order(order 4, 1250 cents) -> {:?} in {} ms",
        payments::charge_order(&client(&base, 300, false), &two, 4, 1_250).await,
        t.elapsed().as_millis()
    );
    println!("   {}  <- the customer of order 4 is charged twice", provider.stats());

    println!("== 5. every answer is late: both attempts time out");
    provider.reset(99, 1_500);
    let t = Instant::now();
    println!(
        "   charge_order(order 5, 1250 cents) -> {:?} in {} ms",
        payments::charge_order(&client(&base, 300, true), &two, 5, 1_250).await,
        t.elapsed().as_millis()
    );
    println!("   {}", provider.stats());

    println!("== 6. nothing listens on the provider's address (client timeout 5000 ms, one attempt)");
    let t = Instant::now();
    let one = payments::Config { charge_attempts: 1 };
    let got = payments::charge_order(&client("http://127.0.0.1:56489", 5_000, true), &one, 6, 1_250).await;
    println!("   charge_order(order 6) -> {got:?} in {} ms", t.elapsed().as_millis());

    println!("== 7. through HTTP: the domain's error becomes a status code at the edge");
    tokio::time::sleep(Duration::from_millis(1_600)).await; // let the mock finish its late answers
    provider.reset(0, 0);
    let pool = fresh_db("rsvc_external", 5, 3_000).await;
    seed_items(&pool).await;
    sqlx::query("INSERT INTO items (sku, name, unit_price_cents, stock) VALUES ('D-4', 'Declined thing', 66600, 9)")
        .execute(&pool)
        .await
        .expect("item");
    let mut api = Proc::spawn("api", &["--stop-on-stdin"], &api_vars("rsvc_external"));
    let http = reqwest::Client::new();
    assert!(wait_ready(&http).await, "api did not become ready");
    let json = Some("application/json");
    show(&http, "place order 1 (2 x A-1)", "POST", "/orders", json, &order_json(1, "ana", "A-1", 2)).await;
    show(&http, "charge order 1", "POST", "/orders/1/charge", None, "").await;
    show(&http, "place order 2 (1 x D-4, an amount the mock declines)", "POST", "/orders", json, &order_json(2, "ana", "D-4", 1)).await;
    show(&http, "charge order 2", "POST", "/orders/2/charge", None, "").await;
    show(&http, "charge an order that does not exist", "POST", "/orders/9/charge", None, "").await;
    api.stop().await;
    println!("== api exit code: {:?}", api.wait_exit(Duration::from_secs(10)).await);
}
