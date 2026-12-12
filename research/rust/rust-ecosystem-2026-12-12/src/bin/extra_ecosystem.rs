use std::time::Duration;

use deadpool::managed::{Manager, Metrics, Pool, RecycleResult};
use figment::{Figment, providers::{Format, Serialized, Toml}};
use nom::Parser;
use nom::bytes::complete::take_while1;
use nom::character::complete::char as nom_char;
use nom::sequence::separated_pair;
use ratatui::{Terminal, backend::TestBackend, widgets::{Block, Borders, Paragraph}};
use rkyv::{Archive, Deserialize as RkyvDeserialize, Serialize as RkyvSerialize};
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use time::{OffsetDateTime, format_description::well_known::Rfc3339};

#[derive(Debug, Serialize, Deserialize)]
struct AppCfg {
    host: String,
    port: u16,
}

#[derive(Archive, RkyvSerialize, RkyvDeserialize, Debug, PartialEq)]
struct Record {
    id: u32,
    name: String,
    active: bool,
}

struct DummyManager;
impl Manager for DummyManager {
    type Type = u32;
    type Error = ();
    async fn create(&self) -> Result<u32, ()> { Ok(100) }
    async fn recycle(&self, _obj: &mut u32, _metrics: &Metrics) -> RecycleResult<()> { Ok(()) }
}

fn nom_parse_kv(input: &str) -> nom::IResult<&str, (&str, &str)> {
    separated_pair(
        take_while1(|c: char| c.is_ascii_alphanumeric() || c == '_'),
        nom_char('='),
        take_while1(|c: char| !c.is_ascii_whitespace()),
    )
    .parse(input)
}

#[tokio::main(flavor = "current_thread")]
async fn main() {
    // 1. figment: layered providers + value provenance metadata
    let defaults = AppCfg { host: "127.0.0.1".into(), port: 8080 };
    let figment = Figment::from(Serialized::defaults(defaults))
        .merge(Toml::string("port = 9090\n"));
    let cfg: AppCfg = figment.extract().expect("figment extract");
    let port_meta = figment.find_metadata("port").map(|m| m.name.to_string());
    let host_meta = figment.find_metadata("host").map(|m| m.name.to_string());
    println!("figment cfg={cfg:?} host_source={host_meta:?} port_source={port_meta:?}");

    // 2. config crate: layered TOML + override into serde struct
    let built = config::Config::builder()
        .set_default("host", "127.0.0.1").unwrap()
        .set_default("port", 8080).unwrap()
        .add_source(config::File::from_str("port = 7070", config::FileFormat::Toml))
        .build()
        .unwrap();
    let cfg2: AppCfg = built.try_deserialize().unwrap();
    println!("config crate cfg={cfg2:?}");

    // 3. ratatui: immediate-mode frame rendering on TestBackend
    let backend = TestBackend::new(24, 3);
    let mut terminal = Terminal::new(backend).unwrap();
    terminal
        .draw(|frame| {
            let p = Paragraph::new("status: ok")
                .block(Block::default().title("svc").borders(Borders::ALL));
            frame.render_widget(p, frame.area());
        })
        .unwrap();
    let buf = terminal.backend().buffer();
    let row1: String = (0..24).map(|x| buf[(x, 1)].symbol()).collect();
    println!("ratatui row1={row1:?}");

    // 4. rusqlite (bundled): WAL pragma + foreign_keys + busy_timeout + query
    let db_path = std::env::temp_dir().join("rust_ecosystem_lab_wal.sqlite3");
    let _ = std::fs::remove_file(&db_path);
    let conn = Connection::open(&db_path).unwrap();
    let mode: String = conn.query_row("PRAGMA journal_mode = WAL;", [], |r| r.get(0)).unwrap();
    conn.execute_batch("PRAGMA foreign_keys = ON;").unwrap();
    conn.busy_timeout(Duration::from_secs(5)).unwrap();
    conn.execute("CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT NOT NULL)", []).unwrap();
    conn.execute("INSERT INTO items (name) VALUES (?1)", ["widget"]).unwrap();
    let item_name: String = conn.query_row("SELECT name FROM items WHERE id = 1", [], |r| r.get(0)).unwrap();
    drop(conn);
    let _ = std::fs::remove_file(&db_path);
    let _ = std::fs::remove_file(db_path.with_extension("sqlite3-wal"));
    let _ = std::fs::remove_file(db_path.with_extension("sqlite3-shm"));
    println!("rusqlite bundled journal_mode={mode} queried={item_name:?}");

    // 5. deadpool: bounded async pool (max_size = 2)
    let pool: Pool<DummyManager> = Pool::builder(DummyManager).max_size(2).build().unwrap();
    let c1 = pool.get().await.unwrap();
    let c2 = pool.get().await.unwrap();
    let status_full = pool.status();
    let timed_out = tokio::time::timeout(Duration::from_millis(30), pool.get()).await.is_err();
    drop(c1);
    drop(c2);
    println!(
        "deadpool max_size={} in_use={} third_wait_timed_out={} available_after_drop={}",
        status_full.max_size,
        status_full.size - status_full.available,
        timed_out,
        pool.status().available
    );

    // 6. rkyv 0.8 + bytecheck: zero-copy access & corrupted-buffer rejection
    let rec = Record { id: 7, name: "alpha".into(), active: true };
    let bytes = rkyv::to_bytes::<rkyv::rancor::Error>(&rec).unwrap();
    let archived = rkyv::access::<ArchivedRecord, rkyv::rancor::Error>(&bytes).unwrap();
    let mut bad = bytes.to_vec();
    bad.truncate(4);
    let bad_err = rkyv::access::<ArchivedRecord, rkyv::rancor::Error>(&bad).is_err();
    println!(
        "rkyv bytes_len={} archived_id={} archived_name={:?} truncated_rejected={bad_err}",
        bytes.len(),
        archived.id.to_native(),
        archived.name.as_str()
    );

    // 7. nom 8: zero-copy parser combinator
    let src = "env=prod rest";
    let (rem, (k, v)) = nom_parse_kv(src).unwrap();
    println!("nom parsed: key={k} val={v} rem={rem:?} zero_copy={}", k.as_ptr() == src.as_ptr());

    // 8. time 0.3: RFC 3339 parsing
    let dt = OffsetDateTime::parse("2026-12-12T07:30:00+07:00", &Rfc3339).unwrap();
    println!("time parsed utc_offset={} unix_ts={}", dt.offset(), dt.unix_timestamp());
}
