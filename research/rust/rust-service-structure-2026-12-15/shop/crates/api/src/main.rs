//! The `api` binary. Thin on purpose: read the environment once, validate it,
//! hand the typed configuration to the library.
use api::config::AppConfig;
use envcfg::Vars;
use std::process::ExitCode;

#[tokio::main]
async fn main() -> ExitCode {
    let vars = Vars::from_process_env(); // the only read of the process environment
    let cfg = match AppConfig::load(&vars) {
        Ok(cfg) => cfg,
        Err(problems) => {
            eprint!("api: not started. {problems}");
            return ExitCode::from(2);
        }
    };
    println!("api: configuration ok: {cfg:?}");
    let stop_on_stdin = std::env::args().any(|a| a == "--stop-on-stdin");
    match api::serve(cfg, stop_signal(stop_on_stdin)).await {
        Ok(()) => {
            println!("api: stopped cleanly");
            ExitCode::SUCCESS
        }
        Err(e) => {
            eprintln!("api: {e}");
            ExitCode::FAILURE
        }
    }
}

/// Ctrl+C, or (lab) one line on standard input: a script on Windows cannot
/// send Ctrl+C to a background process, so the lab writes a line instead.
async fn stop_signal(stop_on_stdin: bool) {
    let ctrl_c = async {
        let _ = tokio::signal::ctrl_c().await;
    };
    let stdin_line = async {
        if stop_on_stdin {
            use tokio::io::AsyncBufReadExt;
            let mut line = String::new();
            let _ = tokio::io::BufReader::new(tokio::io::stdin()).read_line(&mut line).await;
        } else {
            std::future::pending::<()>().await;
        }
    };
    tokio::select! {
        () = ctrl_c => {},
        () = stdin_line => {},
    }
}
