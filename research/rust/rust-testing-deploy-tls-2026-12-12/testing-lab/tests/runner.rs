//! Tests for comparing `cargo test` and `cargo nextest run`.
use std::io::Write;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;

fn record(name: &str) {
    if let Ok(path) = std::env::var("LAB_PID_LOG") {
        let mut f = std::fs::OpenOptions::new().create(true).append(true).open(path).unwrap();
        // One write call per line, so concurrent appends do not interleave.
        f.write_all(format!("{name} pid={}\n", std::process::id()).as_bytes()).unwrap();
    }
    std::thread::sleep(Duration::from_millis(300));
}

#[test] fn slow_a() { record("slow_a"); }
#[test] fn slow_b() { record("slow_b"); }
#[test] fn slow_c() { record("slow_c"); }
#[test] fn slow_d() { record("slow_d"); }
#[test] fn slow_e() { record("slow_e"); }
#[test] fn slow_f() { record("slow_f"); }
#[test] fn slow_g() { record("slow_g"); }
#[test] fn slow_h() { record("slow_h"); }

/// Fails on its first run and passes afterwards, when `LAB_FLAKY_FILE` is set.
#[test]
fn flaky_once() {
    if let Ok(path) = std::env::var("LAB_FLAKY_FILE") {
        if std::fs::metadata(&path).is_err() {
            std::fs::write(&path, "seen").unwrap();
            panic!("flaky_once: first attempt fails");
        }
    }
}

/// Process-global state shared by two tests. With `LAB_GLOBAL=1`, each test
/// asserts it is the first to touch the counter.
static COUNTER: AtomicUsize = AtomicUsize::new(0);

fn first_toucher(name: &str) {
    if std::env::var_os("LAB_GLOBAL").is_some() {
        let before = COUNTER.fetch_add(1, Ordering::SeqCst);
        assert_eq!(before, 0, "{name} saw COUNTER={before}: another test in this process ran first");
    }
}

#[test] fn global_one() { first_toucher("global_one"); }
#[test] fn global_two() { first_toucher("global_two"); }

#[test]
#[ignore]
fn planted_failure() {
    assert_eq!(1 + 1, 3, "planted failure");
}
