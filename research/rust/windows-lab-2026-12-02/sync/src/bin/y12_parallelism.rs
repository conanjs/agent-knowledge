fn main() {
    println!("available_parallelism = {}, rayon threads = {}", std::thread::available_parallelism().unwrap(), rayon::current_num_threads());
    let q = std::fs::read_to_string("/sys/fs/cgroup/cpu.max").unwrap_or_else(|_| "n/a".into());
    let s = std::fs::read_to_string("/sys/fs/cgroup/cpuset.cpus.effective").unwrap_or_else(|_| "n/a".into());
    println!("cgroup cpu.max = {} | cpuset.cpus.effective = {}", q.trim(), s.trim());
}
