// T-206: a stored, type-erased async callback as `Box<dyn Fn(..) -> BoxFuture<..>>`, the form the deep
// dive (§3.5 and the §5 callback table) recommends because `Box<dyn AsyncFn(..)>` is E0038 (a13).
// Expected: builds; three different callbacks in one Vec, each driven by block_on; one called inside
// exec::spawn (needs Send + 'static); a callback whose future borrows its &str argument.
include!("../../src/exec.rs");
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;
use std::task::{Context, Poll};

type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;
type Callback = Box<dyn Fn(u32) -> BoxFuture<'static, String> + Send + Sync>;
type StrCallback = Box<dyn for<'a> Fn(&'a str) -> BoxFuture<'a, usize> + Send + Sync>;

// Returns Pending once (waking itself first), so block_on really parks and re-polls.
struct YieldOnce(bool);
impl Future for YieldOnce {
    type Output = ();
    fn poll(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<()> {
        if self.0 { return Poll::Ready(()); }
        self.0 = true;
        cx.waker().wake_by_ref();
        Poll::Pending
    }
}

async fn double(x: u32) -> String { format!("double: {}", x * 2) }
fn len_of(s: &str) -> BoxFuture<'_, usize> { Box::pin(async move { YieldOnce(false).await; s.len() }) }

fn main() {
    let name = Arc::new(String::from("worker"));
    let callbacks: Vec<Callback> = vec![
        // an async fn item, boxed by a closure
        Box::new(|x| Box::pin(double(x))),
        // a closure capturing an Arc; its future clones the Arc and awaits a Pending-once future
        Box::new(move |x| {
            let name = Arc::clone(&name);
            Box::pin(async move { YieldOnce(false).await; format!("{name} #{x}") })
        }),
        // a closure whose future is an async block with no captures
        Box::new(|x| Box::pin(async move { format!("plus one: {}", x + 1) })),
    ];
    for (i, cb) in callbacks.iter().enumerate() {
        println!("callback {i}: {}", exec::block_on(cb(3)));
    }
    let shared = Arc::new(callbacks);
    let h = {
        let shared = Arc::clone(&shared);
        exec::spawn(async move { shared[1](9).await })
    };
    println!("spawned through Arc<Vec<Callback>>: {}", h.join().unwrap());
    let by_ref: StrCallback = Box::new(len_of);
    let text = String::from("borrowed argument");
    println!("StrCallback(&text) = {}", exec::block_on(by_ref(&text)));
    println!("size_of Callback = {} bytes", std::mem::size_of::<Callback>());
}
