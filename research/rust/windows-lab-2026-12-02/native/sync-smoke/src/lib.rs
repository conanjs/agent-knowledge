//! Helpers shared by the synchronization lab binaries.
//! Native Windows copy: the Linux versions read /proc, which Windows does not have, so each helper also has a
//! Windows version (GetProcessTimes, K32GetProcessMemoryInfo; Windows has no load average). The Linux code is unchanged.
use std::time::Duration;

/// CPU time (user + system) used so far by this process, from /proc/self/stat (10 ms ticks).
#[cfg(not(windows))]
pub fn cpu_time() -> Duration {
    let s = std::fs::read_to_string("/proc/self/stat").unwrap();
    let f: Vec<&str> = s.rsplit(')').next().unwrap().split_whitespace().collect();
    let ticks: u64 = f[11].parse::<u64>().unwrap() + f[12].parse::<u64>().unwrap();
    Duration::from_millis(ticks * 10)
}

/// Peak resident memory of this process (VmHWM) in KiB.
#[cfg(not(windows))]
pub fn peak_rss_kib() -> u64 {
    let s = std::fs::read_to_string("/proc/self/status").unwrap();
    s.lines().find(|l| l.starts_with("VmHWM:")).unwrap().split_whitespace().nth(1).unwrap().parse().unwrap()
}

/// The three load averages, as printed by /proc/loadavg.
#[cfg(not(windows))]
pub fn load_avg() -> String {
    let s = std::fs::read_to_string("/proc/loadavg").unwrap();
    s.split_whitespace().take(3).collect::<Vec<_>>().join(" ")
}

#[cfg(windows)]
mod win {
    use std::ffi::c_void;
    #[repr(C)]
    #[derive(Default)]
    pub struct FileTime { pub low: u32, pub high: u32 }
    #[repr(C)]
    #[derive(Default)]
    pub struct MemCounters { pub cb: u32, pub page_fault_count: u32, pub peak_working_set: usize, pub working_set: usize, pub quota_peak_paged: usize, pub quota_paged: usize, pub quota_peak_nonpaged: usize, pub quota_nonpaged: usize, pub pagefile_usage: usize, pub peak_pagefile_usage: usize }
    #[link(name = "kernel32")]
    unsafe extern "system" {
        pub fn GetCurrentProcess() -> *mut c_void;
        pub fn GetProcessTimes(p: *mut c_void, creation: *mut FileTime, exit: *mut FileTime, kernel: *mut FileTime, user: *mut FileTime) -> i32;
        pub fn K32GetProcessMemoryInfo(p: *mut c_void, counters: *mut MemCounters, cb: u32) -> i32;
    }
    pub fn ticks(t: &FileTime) -> u64 { ((t.high as u64) << 32) | t.low as u64 } // 100 ns units
}

/// CPU time (user + kernel) used so far by this process, from GetProcessTimes (100 ns units).
#[cfg(windows)]
pub fn cpu_time() -> Duration {
    let (mut c, mut e, mut k, mut u) = Default::default();
    let ok = unsafe { win::GetProcessTimes(win::GetCurrentProcess(), &mut c, &mut e, &mut k, &mut u) };
    assert!(ok != 0, "GetProcessTimes: {}", std::io::Error::last_os_error());
    Duration::from_nanos((win::ticks(&k) + win::ticks(&u)) * 100)
}

/// Peak working set of this process in KiB, from K32GetProcessMemoryInfo (the nearest counterpart of VmHWM).
#[cfg(windows)]
pub fn peak_rss_kib() -> u64 {
    let mut m = win::MemCounters { cb: std::mem::size_of::<win::MemCounters>() as u32, ..Default::default() };
    let ok = unsafe { win::K32GetProcessMemoryInfo(win::GetCurrentProcess(), &mut m, m.cb) };
    assert!(ok != 0, "K32GetProcessMemoryInfo: {}", std::io::Error::last_os_error());
    (m.peak_working_set / 1024) as u64
}

/// Windows has no load average; the wave-B script records the Windows CPU use before and after each pass instead.
#[cfg(windows)]
pub fn load_avg() -> String { "n/a (Windows has no load average)".to_string() }

/// Formats a duration in milliseconds with one decimal.
pub fn ms(d: Duration) -> String { format!("{:.1} ms", d.as_secs_f64() * 1000.0) }
