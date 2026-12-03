// One task owns the state (actor) vs Arc<std Mutex> vs Arc<tokio Mutex>: 100 tasks x 1,000 increments.
use std::collections::HashMap;
use std::sync::Arc;
use std::time::Instant;
use tokio::sync::{mpsc, oneshot};
enum Cmd { Incr(u32), Get(u32, oneshot::Sender<u64>) }
async fn actor(mut rx: mpsc::Receiver<Cmd>) { let mut counts: HashMap<u32, u64> = HashMap::new(); while let Some(cmd) = rx.recv().await { match cmd { Cmd::Incr(k) => *counts.entry(k).or_insert(0) += 1, Cmd::Get(k, reply) => { let _ = reply.send(*counts.get(&k).unwrap_or(&0)); } } } }
#[tokio::main]
async fn main() {
    for round in 1..=3 {
        let (tx, rx) = mpsc::channel::<Cmd>(1024);
        let owner = tokio::spawn(actor(rx));
        let t = Instant::now();
        let hs: Vec<_> = (0..100).map(|i| { let tx = tx.clone(); tokio::spawn(async move { for j in 0..1000u32 { tx.send(Cmd::Incr((i * 1000 + j) % 10)).await.unwrap(); } }) }).collect();
        for h in hs { h.await.unwrap(); }
        let mut total = 0;
        for k in 0..10 { let (rtx, rrx) = oneshot::channel(); tx.send(Cmd::Get(k, rtx)).await.unwrap(); total += rrx.await.unwrap(); }
        let d_actor = t.elapsed(); drop(tx); owner.await.unwrap();
        let m = Arc::new(std::sync::Mutex::new(HashMap::<u32, u64>::new())); let t = Instant::now();
        let hs: Vec<_> = (0..100).map(|i| { let m = m.clone(); tokio::spawn(async move { for j in 0..1000u32 { *m.lock().unwrap().entry((i * 1000 + j) % 10).or_insert(0) += 1; } }) }).collect();
        for h in hs { h.await.unwrap(); }
        let total_std: u64 = m.lock().unwrap().values().sum(); let d_std = t.elapsed();
        let m = Arc::new(tokio::sync::Mutex::new(HashMap::<u32, u64>::new())); let t = Instant::now();
        let hs: Vec<_> = (0..100).map(|i| { let m = m.clone(); tokio::spawn(async move { for j in 0..1000u32 { *m.lock().await.entry((i * 1000 + j) % 10).or_insert(0) += 1; } }) }).collect();
        for h in hs { h.await.unwrap(); }
        let total_tokio: u64 = m.lock().await.values().sum(); let d_tokio = t.elapsed();
        println!("round {round}: actor {:?} (total {total}) | std Mutex {:?} (total {total_std}) | tokio Mutex {:?} (total {total_tokio})", d_actor, d_std, d_tokio);
    }
}
