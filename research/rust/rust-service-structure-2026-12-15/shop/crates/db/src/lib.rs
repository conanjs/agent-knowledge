//! db: the service's one database. Both binaries connect through this crate,
//! and the one migrations folder lives here.
use envcfg::Secret;
use sqlx::PgPool;
use sqlx::postgres::PgPoolOptions;
use std::time::Duration;

/// What this crate reads from the environment (prefix `DB_`).
#[derive(Debug, Clone)]
pub struct Config {
    pub url: Secret,
    pub max_connections: u32,
    pub acquire_timeout_ms: u64,
}

impl Config {
    pub fn load(r: &mut envcfg::Reader<'_>) -> Option<Self> {
        let url = r.secret("DB_URL");
        let max = r.or_default("DB_MAX_CONNECTIONS", 5_u32);
        r.check("DB_MAX_CONNECTIONS", max.is_none_or(|n| (1..=100).contains(&n)), "between 1 and 100");
        let acquire = r.or_default("DB_ACQUIRE_TIMEOUT_MS", 3_000_u64);
        Some(Self {
            url: url?,
            max_connections: max?,
            acquire_timeout_ms: acquire?,
        })
    }
}

/// Every migration of the database, embedded at compile time from ./migrations.
pub static MIGRATOR: sqlx::migrate::Migrator = sqlx::migrate!();

pub async fn connect(cfg: &Config) -> Result<PgPool, sqlx::Error> {
    PgPoolOptions::new()
        .max_connections(cfg.max_connections)
        .acquire_timeout(Duration::from_millis(cfg.acquire_timeout_ms))
        .connect(cfg.url.expose())
        .await
}
