//! Helpers shared by the synchronization lab binaries.
use std::time::Duration;

/// CPU time (user + system) used so far by this process, from /proc/self/stat (10 ms ticks).
pub fn cpu_time() -> Duration {
    let s = std::fs::read_to_string("/proc/self/stat").unwrap();
    let f: Vec<&str> = s.rsplit(')').next().unwrap().split_whitespace().collect();
    let ticks: u64 = f[11].parse::<u64>().unwrap() + f[12].parse::<u64>().unwrap();
    Duration::from_millis(ticks * 10)
}

/// Peak resident memory of this process (VmHWM) in KiB.
pub fn peak_rss_kib() -> u64 {
    let s = std::fs::read_to_string("/proc/self/status").unwrap();
    s.lines().find(|l| l.starts_with("VmHWM:")).unwrap().split_whitespace().nth(1).unwrap().parse().unwrap()
}

/// The three load averages, as printed by /proc/loadavg.
pub fn load_avg() -> String {
    let s = std::fs::read_to_string("/proc/loadavg").unwrap();
    s.split_whitespace().take(3).collect::<Vec<_>>().join(" ")
}

/// Formats a duration in milliseconds with one decimal.
pub fn ms(d: Duration) -> String { format!("{:.1} ms", d.as_secs_f64() * 1000.0) }
