//! Thin entry point: read stdin, call the library, print JSON, map errors to exit codes.

use std::io::Read;
use std::process::ExitCode;

fn main() -> ExitCode {
    let mut text = String::new();
    if let Err(e) = std::io::stdin().read_to_string(&mut text) {
        eprintln!("tally: cannot read stdin: {e}");
        return ExitCode::from(2);
    }
    match tally_core::summarize(&text) {
        Ok(summary) => {
            println!(
                "{}",
                serde_json::to_string(&summary).expect("Summary serializes")
            );
            ExitCode::SUCCESS
        }
        Err(e) => {
            eprintln!("tally: {e}");
            ExitCode::from(1)
        }
    }
}
