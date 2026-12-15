//! WebSocket: fan-out through a bounded broadcast channel, a slow client, and shutdown.
use crate::common::{API_ADDR, Proc, api_vars, fresh_db, order_json, seed_items, wait_ready};
use futures_util::StreamExt;
use std::time::{Duration, Instant};
use tokio::sync::{broadcast, mpsc};
use tokio_tungstenite::tungstenite::Message;

type Socket = tokio_tungstenite::WebSocketStream<tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>>;

async fn connect(query: &str) -> Socket {
    let (socket, _) = tokio_tungstenite::connect_async(format!("ws://{API_ADDR}/ws/orders{query}")).await.expect("websocket connect");
    socket
}

/// Reads until nothing arrives for `quiet_ms`. Returns (order messages, lag notices, missed total, how it ended).
async fn drain(socket: &mut Socket, quiet_ms: u64) -> (usize, usize, u64, String) {
    let (mut orders, mut lag_notices, mut missed) = (0, 0, 0_u64);
    loop {
        match tokio::time::timeout(Duration::from_millis(quiet_ms), socket.next()).await {
            Err(_) => return (orders, lag_notices, missed, "quiet".into()),
            Ok(None) => return (orders, lag_notices, missed, "stream ended".into()),
            Ok(Some(Err(e))) => return (orders, lag_notices, missed, format!("error: {e}")),
            Ok(Some(Ok(Message::Text(text)))) => {
                if text.contains("\"lagged\"") {
                    lag_notices += 1;
                    let v: serde_json::Value = serde_json::from_str(&text).unwrap_or_default();
                    missed += v["missed"].as_u64().unwrap_or(0);
                } else {
                    orders += 1;
                }
            }
            Ok(Some(Ok(Message::Close(frame)))) => {
                let how = frame.map_or("close frame without a code".to_owned(), |f| {
                    format!("close frame, code {} ({:?}), reason {:?}", u16::from(f.code), f.code, f.reason.as_str())
                });
                return (orders, lag_notices, missed, how);
            }
            Ok(Some(Ok(_))) => {}
        }
    }
}

async fn channels() {
    println!("== A. the two channel shapes, without any socket");
    println!("-- mpsc::channel(8), sender awaits `send`, receiver not reading");
    let (tx, _rx_kept_but_not_read) = mpsc::channel::<u32>(8);
    let mut accepted = 0;
    for i in 0..20 {
        match tokio::time::timeout(Duration::from_millis(300), tx.send(i)).await {
            Ok(Ok(())) => accepted += 1,
            _ => break,
        }
    }
    println!("   sends that returned: {accepted}; send number {} was still waiting after 300 ms", accepted + 1);
    println!("   try_send on the full channel: {:?}", tx.try_send(99).map_err(|e| e.to_string()));

    println!("-- broadcast::channel(16), 100 sends, one receiver that reads only afterwards");
    let (tx, mut rx) = broadcast::channel::<u32>(16);
    let t = Instant::now();
    for i in 0..100 {
        let _ = tx.send(i);
    }
    println!("   100 sends returned in {} microseconds, none waited", t.elapsed().as_micros());
    println!("   first recv: {:?}", rx.recv().await);
    let mut rest = Vec::new();
    while let Ok(v) = rx.try_recv() {
        rest.push(v);
    }
    println!("   then {} values, {} to {}", rest.len(), rest.first().unwrap_or(&0), rest.last().unwrap_or(&0));
}

async fn slow_client(http: &reqwest::Client) {
    println!("== B. the real service: WS_BUFFER=16, two sockets, 100 orders through POST /orders");
    let mut fast = connect("").await;
    let mut slow = connect("?delay_ms=30").await; // the server waits 30 ms after each message to this socket
    tokio::time::sleep(Duration::from_millis(100)).await;
    let (mut created, mut slowest_ms) = (0, 0_u128);
    let t_all = Instant::now();
    for id in 1..=100_i64 {
        let t = Instant::now();
        let resp = http
            .post(format!("http://{API_ADDR}/orders"))
            .header("content-type", "application/json")
            .body(order_json(id, "ana", "B-2", 1))
            .send()
            .await
            .expect("post");
        if resp.status().as_u16() == 201 {
            created += 1;
        }
        slowest_ms = slowest_ms.max(t.elapsed().as_millis());
    }
    println!(
        "   {created} of 100 requests answered 201 in {} ms in total; the slowest took {slowest_ms} ms",
        t_all.elapsed().as_millis()
    );
    let (orders, lags, missed, _) = drain(&mut fast, 500).await;
    println!("   fast socket: {orders} order messages, {lags} lag notice(s), {missed} missed");
    let (orders, lags, missed, _) = drain(&mut slow, 1_000).await;
    println!(
        "   slow socket: {orders} order messages, {lags} lag notice(s), {missed} missed; {orders} + {missed} = {}",
        orders as u64 + missed
    );
}

async fn shutdown(close_on_shutdown: bool) {
    println!("== C. stop the service with one socket open, WS_CLOSE_ON_SHUTDOWN={close_on_shutdown}");
    let mut vars = api_vars("rsvc_ws");
    vars.push(("WS_CLOSE_ON_SHUTDOWN", close_on_shutdown.to_string()));
    let mut api = Proc::spawn("api", &["--stop-on-stdin"], &vars);
    let http = reqwest::Client::new();
    assert!(wait_ready(&http).await, "api did not become ready");
    let mut socket = connect("").await;
    tokio::time::sleep(Duration::from_millis(100)).await;
    let t = Instant::now();
    api.stop().await;
    let (_, _, _, how) = drain(&mut socket, 8_000).await;
    println!("   the client saw, {} ms after the stop: {how}", t.elapsed().as_millis());
    println!("   api exit code: {:?}, {} ms after the stop", api.wait_exit(Duration::from_secs(10)).await, t.elapsed().as_millis());
}

pub async fn run() {
    channels().await;

    let pool = fresh_db("rsvc_ws", 5, 3_000).await;
    seed_items(&pool).await;
    sqlx::query("UPDATE items SET stock = 1000 WHERE sku = 'B-2'").execute(&pool).await.expect("stock");
    let mut vars = api_vars("rsvc_ws");
    vars.push(("WS_BUFFER", "16".to_owned()));
    let mut api = Proc::spawn("api", &["--stop-on-stdin"], &vars);
    let http = reqwest::Client::new();
    assert!(wait_ready(&http).await, "api did not become ready");
    slow_client(&http).await;
    api.stop().await;
    println!("   api exit code: {:?}", api.wait_exit(Duration::from_secs(10)).await);

    shutdown(true).await;
    shutdown(false).await;
}
