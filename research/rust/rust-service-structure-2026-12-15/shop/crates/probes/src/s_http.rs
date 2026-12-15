//! HTTP edge: request DTO -> validation -> domain -> response DTO, against the real `api` binary.
use crate::common::{Proc, api_vars, fresh_db, order_json, seed_items, show, stock_of, wait_ready};
use std::time::Duration;

pub async fn run() {
    let pool = fresh_db("rsvc_http", 5, 3_000).await;
    seed_items(&pool).await;
    let mut vars = api_vars("rsvc_http");
    vars.push(("HTTP_BODY_LIMIT_BYTES", "1024".to_owned()));
    vars.push(("ORDERS_MAX_QUANTITY", "10".to_owned()));
    println!("== start api with HTTP_BODY_LIMIT_BYTES=1024 and ORDERS_MAX_QUANTITY=10; items: A-1 stock 5 at 1250, B-2 stock 50 at 400, C-3 stock 2 at 899");
    let mut api = Proc::spawn("api", &["--stop-on-stdin"], &vars);
    let http = reqwest::Client::new();
    assert!(wait_ready(&http).await, "api did not become ready");
    let json = Some("application/json");

    show(&http, "1. a valid request", "POST", "/orders", json, &order_json(1, "ana", "A-1", 2)).await;
    let with_extra = r#"{"order_id":2,"customer":"ana","sku":"A-1","quantity":1,"coupon":"FREE"}"#;
    show(&http, "2. an unknown field, DTO with #[serde(deny_unknown_fields)]", "POST", "/orders", json, with_extra).await;
    show(&http, "3. the same body, DTO without deny_unknown_fields", "POST", "/orders-lenient", json, with_extra).await;
    show(
        &http,
        "4. a field of the wrong type",
        "POST",
        "/orders",
        json,
        r#"{"order_id":3,"customer":"ana","sku":"A-1","quantity":"two"}"#,
    )
    .await;
    show(&http, "5. a missing field", "POST", "/orders", json, r#"{"order_id":3,"customer":"ana","sku":"A-1"}"#).await;
    show(&http, "6. malformed JSON", "POST", "/orders", json, r#"{"order_id":3,"customer":"ana","#).await;
    show(&http, "7. no Content-Type header", "POST", "/orders", None, &order_json(3, "ana", "A-1", 1)).await;
    let big = format!(r#"{{"order_id":3,"customer":"{}","sku":"A-1","quantity":1}}"#, "x".repeat(2_000));
    show(&http, "8. a body over the limit (1024 bytes)", "POST", "/orders", json, &big).await;
    show(
        &http,
        "9. well-formed but invalid: quantity 0 (TryFrom<CreateOrderRequest> for NewOrder fails)",
        "POST",
        "/orders",
        json,
        &order_json(3, "ana", "A-1", 0),
    )
    .await;
    show(
        &http,
        "10. over the configured limit: quantity 11 with ORDERS_MAX_QUANTITY=10",
        "POST",
        "/orders",
        json,
        &order_json(3, "ana", "B-2", 11),
    )
    .await;
    show(&http, "11. an unknown sku", "POST", "/orders", json, &order_json(3, "ana", "Z-9", 1)).await;
    show(&http, "12. more than is in stock (C-3 has 2)", "POST", "/orders", json, &order_json(3, "ana", "C-3", 3)).await;
    show(&http, "13. an order id that exists", "POST", "/orders", json, &order_json(1, "ana", "B-2", 1)).await;
    show(&http, "14. the read model", "GET", "/orders/summary", None, "").await;
    println!(
        "== state: stock A-1={}, B-2={}, C-3={}",
        stock_of(&pool, "A-1").await,
        stock_of(&pool, "B-2").await,
        stock_of(&pool, "C-3").await
    );

    api.stop().await;
    println!("== api exit code: {:?}", api.wait_exit(Duration::from_secs(10)).await);
}
