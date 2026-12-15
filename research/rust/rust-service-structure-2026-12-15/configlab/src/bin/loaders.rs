//! Four configuration crates, one broken environment. The script sets:
//!   APP_HTTP__LISTEN=localhost:eighty   (malformed socket address)
//!   APP_ORDERS__MAX_QUANTITY=many       (malformed integer)
//!   APP_DB__URL                         (missing)
//! and, for the crates that do not nest, the same three with one underscore.
//! Each loader prints the error it returns.
#![allow(dead_code)] // the structs are only printed with {:?}
use clap::Parser;
use serde::Deserialize;
use std::net::SocketAddr;

// ---- nested shape: a root struct made of one struct per owner -------------------

#[derive(Debug, Deserialize)]
struct Settings {
    http: Http,
    db: Db,
    orders: Orders,
}
#[derive(Debug, Deserialize)]
struct Http {
    listen: SocketAddr,
}
#[derive(Debug, Deserialize)]
struct Db {
    url: String,
}
#[derive(Debug, Deserialize)]
struct Orders {
    max_quantity: u32,
}

// ---- flat shape for envy, which maps one variable to one field ------------------

#[derive(Debug, Deserialize)]
struct Flat {
    http_listen: SocketAddr,
    db_url: String,
    orders_max_quantity: u32,
}

// ---- clap: one Args struct per owner, flattened into the root -------------------

#[derive(Debug, Parser)]
struct Cli {
    #[command(flatten)]
    http: HttpArgs,
    #[command(flatten)]
    db: DbArgs,
    #[command(flatten)]
    orders: OrdersArgs,
}
#[derive(Debug, clap::Args)]
struct HttpArgs {
    #[arg(long = "http-listen", env = "APP_HTTP_LISTEN")]
    listen: SocketAddr,
}
#[derive(Debug, clap::Args)]
struct DbArgs {
    #[arg(long = "db-url", env = "APP_DB_URL", hide_env_values = true)]
    url: String,
}
#[derive(Debug, clap::Args)]
struct OrdersArgs {
    #[arg(long = "orders-max-quantity", env = "APP_ORDERS_MAX_QUANTITY", default_value_t = 100)]
    max_quantity: u32,
}

fn main() {
    println!("-- config 0.15.27: Environment::with_prefix(\"APP\").prefix_separator(\"_\").separator(\"__\"), then try_deserialize::<Settings>()");
    let built = config::Config::builder()
        .add_source(config::Environment::with_prefix("APP").prefix_separator("_").separator("__"))
        .build();
    match built.and_then(|c| c.try_deserialize::<Settings>()) {
        Ok(s) => println!("   loaded: {s:?}"),
        Err(e) => println!("   error: {e}"),
    }

    println!("-- figment 0.10.19: Figment::new().merge(Env::prefixed(\"APP_\").split(\"__\")), then extract::<Settings>()");
    match figment::Figment::new().merge(figment::providers::Env::prefixed("APP_").split("__")).extract::<Settings>() {
        Ok(s) => println!("   loaded: {s:?}"),
        Err(e) => {
            println!("   error count: {}", e.clone().into_iter().count());
            for one in e {
                println!("   error: {one}");
            }
        }
    }

    println!("-- envy 0.4.2: envy::prefixed(\"APP_\").from_env::<Flat>()");
    match envy::prefixed("APP_").from_env::<Flat>() {
        Ok(s) => println!("   loaded: {s:?}"),
        Err(e) => println!("   error: {e}"),
    }

    println!("-- clap 4.6.10: #[arg(env = ...)] on one Args struct per owner, #[command(flatten)] in the root");
    match Cli::try_parse_from(["app"]) {
        Ok(s) => println!("   loaded: {s:?}"),
        Err(e) => {
            for line in e.to_string().lines().filter(|l| !l.trim().is_empty()) {
                println!("   {line}");
            }
        }
    }

    println!("-- envy from a list instead of the environment: envy::prefixed(\"APP_\").from_iter(pairs)");
    let pairs = vec![
        ("APP_HTTP_LISTEN".to_owned(), "127.0.0.1:8080".to_owned()),
        ("APP_DB_URL".to_owned(), "postgres://example/app".to_owned()),
        ("APP_ORDERS_MAX_QUANTITY".to_owned(), "25".to_owned()),
    ];
    match envy::prefixed("APP_").from_iter::<_, Flat>(pairs) {
        Ok(s) => println!("   loaded: {s:?}"),
        Err(e) => println!("   error: {e}"),
    }

    println!("-- config from a map instead of the environment: Environment::...source(Some(map))");
    let map: config::Map<String, String> = [
        ("APP_HTTP__LISTEN".to_owned(), "127.0.0.1:8080".to_owned()),
        ("APP_DB__URL".to_owned(), "postgres://example/app".to_owned()),
        ("APP_ORDERS__MAX_QUANTITY".to_owned(), "25".to_owned()),
    ]
    .into_iter()
    .collect();
    let built = config::Config::builder()
        .add_source(config::Environment::with_prefix("APP").prefix_separator("_").separator("__").source(Some(map)))
        .build();
    match built.and_then(|c| c.try_deserialize::<Settings>()) {
        Ok(s) => println!("   loaded: {s:?}"),
        Err(e) => println!("   error: {e}"),
    }
}
