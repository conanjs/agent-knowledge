//! Windows helper: delivers CTRL_C_EVENT to every process attached to the console of <pid>
//! (the server's console), the way pressing Ctrl+C in that console window would.
//! Usage: send-ctrl-c <pid>. Exit codes: 0 sent, 1 bad argument, 2 AttachConsole failed,
//! 3 GenerateConsoleCtrlEvent failed. On Linux, send SIGTERM with `kill -TERM <pid>` instead.

#[cfg(windows)]
fn main() {
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn FreeConsole() -> i32;
        fn AttachConsole(process_id: u32) -> i32;
        fn SetConsoleCtrlHandler(handler: *const core::ffi::c_void, add: i32) -> i32;
        fn GenerateConsoleCtrlEvent(ctrl_event: u32, process_group_id: u32) -> i32;
    }
    const CTRL_C_EVENT: u32 = 0;

    let Some(pid) = std::env::args().nth(1).and_then(|a| a.parse::<u32>().ok()) else {
        std::process::exit(1);
    };
    // SAFETY: plain Win32 calls with valid arguments; a null handler with add=1 makes this
    // helper ignore the Ctrl+C it is about to send to the console it shares with <pid>.
    unsafe {
        FreeConsole();
        if AttachConsole(pid) == 0 {
            std::process::exit(2);
        }
        SetConsoleCtrlHandler(std::ptr::null(), 1);
        if GenerateConsoleCtrlEvent(CTRL_C_EVENT, 0) == 0 {
            std::process::exit(3);
        }
    }
}

#[cfg(not(windows))]
fn main() {
    eprintln!("Windows only: on Linux send SIGTERM with `kill -TERM <pid>`");
    std::process::exit(1);
}
