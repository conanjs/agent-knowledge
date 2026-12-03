// S2 natively on Windows: the s1b modes, run inside a Job Object that limits the memory this process may commit.
// A Job Object with JOB_OBJECT_LIMIT_PROCESS_MEMORY is the nearest Windows counterpart of a 256 MiB container.
// No crates: the four kernel32 functions and the two structs are declared here.
use std::ffi::c_void;
use std::io::Read;

#[repr(C)]
#[derive(Default)]
struct BasicLimit { per_process_user_time: i64, per_job_user_time: i64, limit_flags: u32, min_ws: usize, max_ws: usize, active_process_limit: u32, affinity: usize, priority_class: u32, scheduling_class: u32 }
#[repr(C)]
#[derive(Default)]
struct IoCounters { r: u64, w: u64, o: u64, rb: u64, wb: u64, ob: u64 }
#[repr(C)]
#[derive(Default)]
struct ExtendedLimit { basic: BasicLimit, io: IoCounters, process_memory_limit: usize, job_memory_limit: usize, peak_process_memory_used: usize, peak_job_memory_used: usize }

const JOB_OBJECT_LIMIT_PROCESS_MEMORY: u32 = 0x0000_0100;
const JOB_OBJECT_EXTENDED_LIMIT_INFORMATION: i32 = 9;

#[link(name = "kernel32")]
unsafe extern "system" {
    fn CreateJobObjectW(attrs: *const c_void, name: *const u16) -> *mut c_void;
    fn SetInformationJobObject(job: *mut c_void, class: i32, info: *const c_void, len: u32) -> i32;
    fn AssignProcessToJobObject(job: *mut c_void, process: *mut c_void) -> i32;
    fn GetCurrentProcess() -> *mut c_void;
}

fn enter_job(limit_bytes: usize) {
    unsafe {
        let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
        assert!(!job.is_null(), "CreateJobObjectW: {}", std::io::Error::last_os_error());
        let mut info = ExtendedLimit::default();
        info.basic.limit_flags = JOB_OBJECT_LIMIT_PROCESS_MEMORY;
        info.process_memory_limit = limit_bytes;
        let ok = SetInformationJobObject(job, JOB_OBJECT_EXTENDED_LIMIT_INFORMATION, &info as *const _ as *const c_void, std::mem::size_of::<ExtendedLimit>() as u32);
        assert!(ok != 0, "SetInformationJobObject: {}", std::io::Error::last_os_error());
        let ok = AssignProcessToJobObject(job, GetCurrentProcess());
        assert!(ok != 0, "AssignProcessToJobObject: {}", std::io::Error::last_os_error());
    }
    println!("in a Job Object with ProcessMemoryLimit = {} MiB", limit_bytes >> 20);
}

fn main() {
    let mut args = std::env::args().skip(1);
    let limit_mib: usize = args.next().unwrap().parse().unwrap();
    let mode = args.next().unwrap();
    if limit_mib > 0 { enter_job(limit_mib << 20); } else { println!("no Job Object limit"); }
    let claimed: usize = 1 << 30; // a length prefix that claims 1 GiB
    match mode.as_str() {
        "try_reserve_claimed" => { let mut v: Vec<u8> = Vec::new(); println!("try_reserve(1 GiB) -> {:?}", v.try_reserve(claimed)); }
        // The same call with the size and the pointer passed through black_box, so the optimizer cannot drop the unused allocation.
        "try_reserve_claimed_bb" => { let mut v: Vec<u8> = Vec::new(); let r = v.try_reserve(std::hint::black_box(claimed)); std::hint::black_box(v.as_ptr()); println!("try_reserve(black_box(1 GiB)) -> {r:?}"); }
        "fill_claimed" => {
            // Trust the claim: reserve 1 GiB, then fill it from the (attacker-controlled) stream.
            let mut v: Vec<u8> = Vec::new();
            println!("try_reserve(1 GiB) -> {:?}", v.try_reserve(claimed));
            std::io::repeat(7).take(claimed as u64).read_to_end(&mut v).unwrap();
            println!("filled {} bytes", v.len());
        }
        "fill_capped" => {
            // Pre-allocate at most 1 MiB, and stop reading at a fixed body limit.
            const MAX_BODY: u64 = 64 << 20;
            let mut v: Vec<u8> = Vec::with_capacity(claimed.min(1 << 20));
            std::io::repeat(7).take(claimed as u64).take(MAX_BODY + 1).read_to_end(&mut v).unwrap();
            println!("read {} bytes, then rejected: over the {} byte limit = {}", v.len(), MAX_BODY, v.len() as u64 > MAX_BODY);
        }
        _ => unreachable!(),
    }
}
