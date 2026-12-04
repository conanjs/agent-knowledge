//! Load script for a quiet machine: N concurrent HTTP/1.1 GETs (one connection each), then a
//! tally of status lines and first body lines, and latency percentiles.
//! Usage: load <host:port> <path> <concurrency>
//! Latencies are only meaningful when nothing else runs on the machine.

use std::{collections::BTreeMap, time::Instant};

use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::TcpStream,
    task::JoinSet,
};

#[tokio::main]
async fn main() {
    let mut args = std::env::args().skip(1);
    let addr = args.next().expect("host:port");
    let path = args.next().expect("path");
    let n: usize = args.next().expect("concurrency").parse().expect("a number");

    let start = Instant::now();
    let mut set = JoinSet::new();
    for _ in 0..n {
        let (addr, path) = (addr.clone(), path.clone());
        set.spawn(async move {
            let t = Instant::now();
            let result = request(&addr, &path).await;
            (result, t.elapsed())
        });
    }

    let mut tally: BTreeMap<String, usize> = BTreeMap::new();
    let mut latencies = Vec::with_capacity(n);
    while let Some(joined) = set.join_next().await {
        let (result, elapsed) = joined.expect("task");
        latencies.push(elapsed);
        let key = match result {
            Ok((status, body)) => format!("{status} | {body}"),
            Err(e) => format!("io error | {e}"),
        };
        *tally.entry(key).or_default() += 1;
    }
    latencies.sort();

    for (key, count) in &tally {
        println!("{count:5}  {key}");
    }
    let pct = |p: f64| latencies[((latencies.len() as f64 - 1.0) * p).round() as usize];
    println!(
        "requests={n} wall={:?} p50={:?} p99={:?} max={:?}",
        start.elapsed(),
        pct(0.50),
        pct(0.99),
        latencies[latencies.len() - 1]
    );
}

async fn request(addr: &str, path: &str) -> std::io::Result<(String, String)> {
    let mut stream = TcpStream::connect(addr).await?;
    let head = format!("GET {path} HTTP/1.1\r\nHost: {addr}\r\nConnection: close\r\n\r\n");
    stream.write_all(head.as_bytes()).await?;
    let mut buf = Vec::new();
    stream.read_to_end(&mut buf).await?;
    let text = String::from_utf8_lossy(&buf);
    let status = text.lines().next().unwrap_or("").to_string();
    let body = text
        .split("\r\n\r\n")
        .nth(1)
        .unwrap_or("")
        .lines()
        .next()
        .unwrap_or("")
        .to_string();
    Ok((status, body))
}
