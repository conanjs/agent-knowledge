// The two Windows-specific steps of the RB-I7 recipe, natively on NTFS:
//   dir_sync <dir>      the recipe's last step, File::open(dir)?.sync_all(), then the same with FILE_FLAG_BACKUP_SEMANTICS
//                       (read access, then write access), which is how a directory handle is opened on Windows
//   open_target <dir>   replace a file that another handle still has open (std opens with FILE_SHARE_DELETE):
//                       first MoveFileExW(MOVEFILE_REPLACE_EXISTING) called directly, then std::fs::rename,
//                       which falls back to SetFileInformationByHandle(FileRenameInfoEx, POSIX semantics) on ACCESS_DENIED
use std::fs::{self, File, OpenOptions};
use std::io::Read;
use std::os::windows::ffi::OsStrExt;
use std::os::windows::fs::OpenOptionsExt;
use std::path::Path;

const FILE_FLAG_BACKUP_SEMANTICS: u32 = 0x0200_0000;
const MOVEFILE_REPLACE_EXISTING: u32 = 0x1;
#[link(name = "kernel32")]
unsafe extern "system" {
    fn MoveFileExW(existing: *const u16, new: *const u16, flags: u32) -> i32;
}
fn wide(p: &Path) -> Vec<u16> { p.as_os_str().encode_wide().chain([0]).collect() }
fn show<T>(label: &str, r: std::io::Result<T>) -> Option<T> {
    match r { Ok(v) => { println!("{label}: Ok"); Some(v) } Err(e) => { println!("{label}: Err({e}) kind={:?}", e.kind()); None } }
}

fn main() {
    let mode = std::env::args().nth(1).unwrap();
    let dir = std::env::args().nth(2).unwrap();
    let dir = Path::new(&dir);
    let _ = fs::remove_dir_all(dir);
    fs::create_dir_all(dir).unwrap();
    match mode.as_str() {
        "dir_sync" => {
            fs::write(dir.join("config.bin"), b"v1").unwrap();
            if let Some(f) = show("File::open(dir)", File::open(dir)) { show("  sync_all on it", f.sync_all()); }
            let ro = OpenOptions::new().read(true).custom_flags(FILE_FLAG_BACKUP_SEMANTICS).open(dir);
            if let Some(f) = show("open(dir) read + FILE_FLAG_BACKUP_SEMANTICS", ro) { show("  sync_all on it", f.sync_all()); }
            let rw = OpenOptions::new().read(true).write(true).custom_flags(FILE_FLAG_BACKUP_SEMANTICS).open(dir);
            if let Some(f) = show("open(dir) read + write + FILE_FLAG_BACKUP_SEMANTICS", rw) { show("  sync_all on it", f.sync_all()); }
        }
        "open_target" => {
            let target = dir.join("config.bin");
            fs::write(&target, b"old version").unwrap();
            let mut held = File::open(&target).unwrap(); // a reader that keeps the old file open
            let tmp1 = dir.join("tmp1");
            fs::write(&tmp1, b"new version 1").unwrap();
            let ok = unsafe { MoveFileExW(wide(&tmp1).as_ptr(), wide(&target).as_ptr(), MOVEFILE_REPLACE_EXISTING) };
            println!("MoveFileExW(tmp1, target, MOVEFILE_REPLACE_EXISTING) with target open: {}", if ok != 0 { "succeeded".to_string() } else { format!("failed: {}", std::io::Error::last_os_error()) });
            let tmp2 = dir.join("tmp2");
            fs::write(&tmp2, b"new version 2").unwrap();
            show("std::fs::rename(tmp2, target) with target open", fs::rename(&tmp2, &target));
            println!("target now reads: {:?}", fs::read_to_string(&target).map_err(|e| e.to_string()));
            let mut s = String::new(); held.read_to_string(&mut s).unwrap();
            println!("the handle opened before the replace reads: {s:?}");
            drop(held);
            let names: Vec<String> = fs::read_dir(dir).unwrap().map(|e| e.unwrap().file_name().to_string_lossy().into_owned()).collect();
            println!("folder after the handle closed: {names:?}");
        }
        _ => unreachable!(),
    }
}
