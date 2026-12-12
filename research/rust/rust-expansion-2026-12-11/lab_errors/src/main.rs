use std::error::Error;
use std::mem::size_of;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::atomic::Ordering;

use lab_errors::{
    BigError, CALLS, eager_fallback, lazy_fallback, parse_stringified, parse_typed,
};

struct DoublePanicGuard {
    guarded: bool,
}

impl Drop for DoublePanicGuard {
    fn drop(&mut self) {
        if self.guarded && std::thread::panicking() {
            println!("drop: thread already panicking, skipping panic");
            return;
        }
        panic!("panic inside Drop");
    }
}

struct DropProbe;
impl Drop for DropProbe {
    fn drop(&mut self) {
        println!("DropProbe dropped");
    }
}

fn main() {
    let arg = std::env::args().nth(1).unwrap_or_default();
    match arg.as_str() {
        "double-panic-abort" => {
            let _ = catch_unwind(|| {
                let _g = DoublePanicGuard { guarded: false };
                panic!("first panic");
            });
            println!("UNREACHABLE after double panic");
        }
        "double-panic-guarded" => {
            let res = catch_unwind(|| {
                let _g = DoublePanicGuard { guarded: true };
                panic!("first panic");
            });
            println!("catch_unwind recovered: is_err={}", res.is_err());
        }
        "panic-mode" => {
            let res = catch_unwind(AssertUnwindSafe(|| {
                let _p = DropProbe;
                panic!("boom");
            }));
            println!("catch_unwind returned is_err={}", res.is_err());
        }
        "debug-assert" => {
            let mut ran = false;
            debug_assert!({
                ran = true;
                true
            });
            println!("debug_assert side effect ran={ran}");
        }
        _ => {
            println!("size_of::<Result<u64, BigError>>() = {}", size_of::<Result<u64, BigError>>());
            println!("size_of::<Result<u64, Box<BigError>>>() = {}", size_of::<Result<u64, Box<BigError>>>());

            CALLS.store(0, Ordering::Relaxed);
            let _ = eager_fallback(Some(String::from("present")));
            println!("eager_fallback calls on Some = {}", CALLS.load(Ordering::Relaxed));

            CALLS.store(0, Ordering::Relaxed);
            let _ = lazy_fallback(Some(String::from("present")));
            println!("lazy_fallback calls on Some = {}", CALLS.load(Ordering::Relaxed));

            let err_str = parse_stringified("abc").unwrap_err();
            println!("stringified error = {err_str}");
            let err_typed = parse_typed("abc").unwrap_err();
            println!(
                "typed error = {err_typed}; source = {:?}; downcast ParseIntError = {}",
                err_typed.source().map(|s| s.to_string()),
                err_typed.source().and_then(|s| s.downcast_ref::<std::num::ParseIntError>()).is_some()
            );

            let io_err = std::fs::File::open("__definitely_missing_lab_file__").unwrap_err();
            println!("io_err kind = {:?}; display = {io_err}", io_err.kind());
        }
    }
}
