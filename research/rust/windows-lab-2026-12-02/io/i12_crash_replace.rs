// Crash test of the atomic-replace recipe (RB-I7): a writer replaces a 64 KiB file in a loop until the
// machine under it is killed; after the restart, `check` says whether the file is one complete version.
// Writer modes:
//   in_place      fs::write(target)                                         (truncate, then write)
//   rename_nosync fs::write(tmp) + fs::rename(tmp, target)                  (no fsync at all)
//   atomic        write tmp + tmp.sync_all() + rename + dir.sync_all()      (the RB-I7 recipe)
// Every version n is "gen=<n, 10 digits>\n" followed by the byte b'a' + n % 26, 65,536 bytes in all.
// In atomic mode the writer prints "durable <n>" after the directory sync of version n.
use std::fs::{self, File};
use std::io::Write;
use std::path::Path;

const SIZE: usize = 64 * 1024;

fn content(n: u64) -> Vec<u8> {
    let mut v = format!("gen={n:010}\n").into_bytes();
    v.resize(SIZE, b'a' + (n % 26) as u8);
    v
}

fn check(dir: &Path) -> String {
    let leftovers: Vec<String> = fs::read_dir(dir).map(|rd| rd.filter_map(|e| e.ok()).map(|e| e.file_name().to_string_lossy().into_owned()).filter(|n| n != "config.bin").collect()).unwrap_or_default();
    let state = match fs::read(dir.join("config.bin")) {
        Err(e) => format!("MISSING ({e})"),
        Ok(d) if d.len() != SIZE => format!("TORN: length {} of {SIZE}", d.len()),
        Ok(d) => match std::str::from_utf8(&d[..15]).ok().and_then(|h| h.strip_prefix("gen=")).and_then(|h| h.trim_end().parse::<u64>().ok()) {
            Some(n) if d == content(n) => format!("INTACT gen={n}"),
            Some(n) => format!("TORN: header gen={n} but the body does not match"),
            None => format!("TORN: no valid header (first bytes {:?})", String::from_utf8_lossy(&d[..16.min(d.len())])),
        },
    };
    format!("check: {state}; other files in the folder: {leftovers:?}")
}

fn write_atomic(dir: &Path, n: u64, sync: bool) {
    let tmp = dir.join(format!(".config.bin.{}.tmp", std::process::id())); // same folder; one name per writer
    let mut f = File::create(&tmp).unwrap();
    f.write_all(&content(n)).unwrap();
    if sync { f.sync_all().unwrap(); }
    drop(f);
    fs::rename(&tmp, dir.join("config.bin")).unwrap();
    if sync { File::open(dir).unwrap().sync_all().unwrap(); } // makes the rename itself durable
}

fn main() {
    let mode = std::env::args().nth(1).unwrap();
    let dir = std::env::args().nth(2).unwrap();
    let dir = Path::new(&dir);
    match mode.as_str() {
        "check" => println!("{}", check(dir)),
        "init" => { let _ = fs::remove_dir_all(dir); fs::create_dir_all(dir).unwrap(); write_atomic(dir, 0, true); File::open(dir.parent().unwrap()).unwrap().sync_all().unwrap(); println!("init: gen=0 written and synced"); }
        "in_place" | "rename_nosync" | "atomic" => {
            let out = std::io::stdout();
            writeln!(out.lock(), "writer {mode} started").unwrap();
            for n in 1.. {
                match mode.as_str() {
                    "in_place" => fs::write(dir.join("config.bin"), content(n)).unwrap(),
                    "rename_nosync" => write_atomic(dir, n, false),
                    _ => { write_atomic(dir, n, true); writeln!(out.lock(), "durable {n}").unwrap(); }
                }
                if mode != "atomic" && n % 1000 == 0 { writeln!(out.lock(), "written {n}").unwrap(); }
            }
        }
        _ => unreachable!(),
    }
}
