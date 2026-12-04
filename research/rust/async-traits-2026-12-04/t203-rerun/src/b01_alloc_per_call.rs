// T-203 claim 1: does the hand-written dyn adapter of ../../src/a07_dyn_boxed.rs cost one heap
// allocation per call? A counting #[global_allocator] wraps the system allocator; each case makes
// N calls and prints how many allocations (and bytes) happened during them.
// Futures are polled once with Waker::noop(), so the polling itself allocates nothing
// (exec::block_on would allocate an Arc for its waker on every call).
use std::alloc::{GlobalAlloc, Layout, System};
use std::future::Future;
use std::hint::black_box;
use std::pin::{Pin, pin};
use std::sync::atomic::{AtomicUsize, Ordering::Relaxed};
use std::task::{Context, Poll, Waker};

struct Counting;
static ALLOCS: AtomicUsize = AtomicUsize::new(0);
static BYTES: AtomicUsize = AtomicUsize::new(0);
unsafe impl GlobalAlloc for Counting {
    unsafe fn alloc(&self, l: Layout) -> *mut u8 {
        ALLOCS.fetch_add(1, Relaxed);
        BYTES.fetch_add(l.size(), Relaxed);
        unsafe { System.alloc(l) }
    }
    unsafe fn alloc_zeroed(&self, l: Layout) -> *mut u8 {
        ALLOCS.fetch_add(1, Relaxed);
        BYTES.fetch_add(l.size(), Relaxed);
        unsafe { System.alloc_zeroed(l) }
    }
    unsafe fn realloc(&self, p: *mut u8, l: Layout, n: usize) -> *mut u8 {
        ALLOCS.fetch_add(1, Relaxed);
        BYTES.fetch_add(n, Relaxed);
        unsafe { System.realloc(p, l, n) }
    }
    unsafe fn dealloc(&self, p: *mut u8, l: Layout) { unsafe { System.dealloc(p, l) } }
}
#[global_allocator]
static GLOBAL: Counting = Counting;

// The same three items as a07: the boxed-future type, the dyn trait and the blanket adapter.
type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;
trait DynStore: Send + Sync {
    fn load<'a>(&'a self, key: u32) -> BoxFuture<'a, String>;
}
trait SendStore: Send + Sync { fn load(&self, key: u32) -> impl Future<Output = String> + Send; }
impl<T: SendStore> DynStore for T {
    fn load<'a>(&'a self, key: u32) -> BoxFuture<'a, String> { Box::pin(SendStore::load(self, key)) }
}
// a07's Mem: its body allocates the String it returns (format!).
struct Mem;
impl SendStore for Mem { async fn load(&self, key: u32) -> String { format!("mem-{key}") } }

// The same shape with an output that allocates nothing, so only the adapter's own allocations count.
type BoxFutureU32<'a> = Pin<Box<dyn Future<Output = u32> + Send + 'a>>;
trait DynNum: Send + Sync { fn get<'a>(&'a self, key: u32) -> BoxFutureU32<'a>; }
trait SendNum: Send + Sync { fn get(&self, key: u32) -> impl Future<Output = u32> + Send; }
impl<T: SendNum> DynNum for T {
    fn get<'a>(&'a self, key: u32) -> BoxFutureU32<'a> { Box::pin(SendNum::get(self, key)) }
}
struct Plus(u32);
impl SendNum for Plus { async fn get(&self, key: u32) -> u32 { self.0 + key } }

// Counter-case: an impl whose future is a zero-sized type.
struct Seven;
impl Future for Seven {
    type Output = u32;
    fn poll(self: Pin<&mut Self>, _: &mut Context<'_>) -> Poll<u32> { Poll::Ready(7) }
}
struct Zst;
impl SendNum for Zst { fn get(&self, _key: u32) -> impl Future<Output = u32> + Send { Seven } }

fn ready<F: Future + ?Sized>(fut: Pin<&mut F>) -> F::Output {
    match fut.poll(&mut Context::from_waker(Waker::noop())) {
        Poll::Ready(v) => v,
        Poll::Pending => panic!("expected the future to be ready on the first poll"),
    }
}

// One call through the trait object: a call to load, one poll, then the drop of the box.
// Kept out of line so that the release assembly shows it as a function of its own.
#[inline(never)]
fn drive_dyn(s: &dyn DynNum, key: u32) -> u32 {
    let mut fut = s.get(key);
    ready(fut.as_mut())
}

const N: usize = 1000;

fn count(label: &str, mut f: impl FnMut(u32) -> u64) {
    let (a0, b0) = (ALLOCS.load(Relaxed), BYTES.load(Relaxed));
    let mut sum = 0u64;
    for k in 0..N as u32 { sum = sum.wrapping_add(f(black_box(k))); }
    let (a, b) = (ALLOCS.load(Relaxed) - a0, BYTES.load(Relaxed) - b0);
    black_box(sum);
    println!("{label}: {a} allocations, {b} bytes in {N} calls ({:.2} allocations per call)", a as f64 / N as f64);
}

fn main() {
    println!("N = {N}");
    let mem = Mem;
    let mem_dyn: &dyn DynStore = black_box(&mem);
    let plus = Plus(1);
    let plus_dyn: &dyn DynNum = black_box(&plus);
    let zst = Zst;
    let zst_dyn: &dyn DynNum = black_box(&zst);

    println!("size_of_val of the boxed future (Mem / String) = {} bytes", std::mem::size_of_val(&*DynStore::load(&mem, 0)));
    println!("size_of_val of the boxed future (Plus / u32) = {} bytes", std::mem::size_of_val(&*DynNum::get(&plus, 0)));
    println!("size_of_val of the boxed future (Zst / Seven) = {} bytes", std::mem::size_of_val(&*DynNum::get(&zst, 0)));

    // String output (a07's Mem): the body's format! allocates in every case.
    count("1 Mem, SendStore::load, static call, no adapter", |k| ready(pin!(SendStore::load(&mem, k))).len() as u64);
    count("2 Mem, adapter through &dyn DynStore", |k| { let mut f = mem_dyn.load(k); ready(f.as_mut()).len() as u64 });
    // u32 output: nothing allocates except the box.
    count("3 Plus, SendNum::get, static call, no adapter", |k| ready(pin!(SendNum::get(&plus, k))) as u64);
    count("4 Plus, adapter through &dyn DynNum", |k| { let mut f = plus_dyn.get(k); ready(f.as_mut()) as u64 });
    count("5 Plus, adapter through &dyn DynNum, out-of-line drive_dyn", |k| drive_dyn(plus_dyn, k) as u64);
    count("6 Plus, adapter called on the concrete type (DynNum::get(&plus, k), no dyn)", |k| { let mut f = DynNum::get(&plus, k); ready(f.as_mut()) as u64 });
    // Counter-case: the boxed future is zero-sized.
    count("7 Zst, adapter through &dyn DynNum", |k| { let mut f = zst_dyn.get(k); ready(f.as_mut()) as u64 });
}
