use clap::{CommandFactory, Parser, Subcommand, ValueEnum};
use tracing::{debug, info, warn};
use tracing_subscriber::{filter::Targets, fmt, prelude::*};

#[derive(Debug, Clone, Copy, ValueEnum)]
enum OutputFormat {
    Text,
    Json,
}

#[derive(Debug, Parser)]
#[command(name = "svcctl", version = "1.0", about = "Demo CLI for clap 4.6")]
struct Cli {
    /// Output format
    #[arg(long, value_enum, default_value_t = OutputFormat::Text)]
    format: OutputFormat,

    /// API endpoint (falls back to SVC_ENDPOINT env var)
    #[arg(long, env = "SVC_ENDPOINT", default_value = "http://127.0.0.1:8080")]
    endpoint: String,

    #[command(subcommand)]
    cmd: Cmd,
}

#[derive(Debug, Subcommand)]
enum Cmd {
    /// Deploy a release
    Deploy {
        #[arg(short, long)]
        tag: String,
        #[arg(long, default_value_t = false)]
        dry_run: bool,
    },
    /// Check service health
    Health,
}

#[tracing::instrument(skip(secret), fields(user = %user))]
fn handle_deploy(user: &str, secret: &str, tag: &str) {
    let _ = secret.len();
    debug!(tag = ?tag, "validating release tag");
    info!(status = "ok", "deploy step completed");
}

fn main() {
    // 1. Verify clap definition invariants (the check to put in a unit test)
    Cli::command().debug_assert();
    println!("clap debug_assert: OK");

    // 2. Parse explicit argv + env fallback
    let parsed = Cli::try_parse_from([
        "svcctl",
        "--format",
        "json",
        "deploy",
        "--tag",
        "v2.4.0",
        "--dry-run",
    ])
    .expect("valid CLI args");
    println!("clap parsed: {parsed:?}");

    let err = Cli::try_parse_from(["svcctl", "--format", "xml", "health"]).unwrap_err();
    println!("clap invalid enum error kind: {:?}", err.kind());

    // 3. tracing-subscriber Registry + Targets filter + fmt::layer()
    let filter: Targets = "warn,cli_tracing=debug".parse().expect("valid filter");
    let subscriber = tracing_subscriber::registry()
        .with(filter)
        .with(fmt::layer().without_time().with_ansi(false).with_target(true));
    tracing::subscriber::set_global_default(subscriber).expect("set subscriber");

    tracing::debug!(target: "other_crate", "this debug event is filtered out");
    warn!(target: "other_crate", "warn from other_crate passes filter");
    handle_deploy("ana", "sk_live_do_not_log", "v2.4.0");
}
