//! The root configuration of the `api` binary: its own two sections plus one
//! section from every crate it wires. Loaded once, in `main`.
use envcfg::{ConfigErrors, Reader, Vars};
use std::net::SocketAddr;

/// HTTP edge (prefix `HTTP_`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct HttpConfig {
    pub listen: SocketAddr,
    pub body_limit_bytes: usize,
}

impl HttpConfig {
    pub fn load(r: &mut Reader<'_>) -> Option<Self> {
        let listen = r.required::<SocketAddr>("HTTP_LISTEN");
        let limit = r.or_default("HTTP_BODY_LIMIT_BYTES", 16 * 1024_usize);
        r.check("HTTP_BODY_LIMIT_BYTES", limit.is_none_or(|n| (1..=10 * 1024 * 1024).contains(&n)), "between 1 and 10485760");
        Some(Self {
            listen: listen?,
            body_limit_bytes: limit?,
        })
    }
}

/// WebSocket edge (prefix `WS_`).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WsConfig {
    /// How many messages the hub keeps for a client that reads slowly.
    pub buffer: usize,
    /// Lab switch: `false` leaves open sockets alone when the server stops.
    pub close_on_shutdown: bool,
}

impl WsConfig {
    pub fn load(r: &mut Reader<'_>) -> Option<Self> {
        let buffer = r.or_default("WS_BUFFER", 16_usize);
        r.check("WS_BUFFER", buffer.is_none_or(|n| (1..=4096).contains(&n)), "between 1 and 4096");
        let close = r.or_default("WS_CLOSE_ON_SHUTDOWN", true);
        Some(Self {
            buffer: buffer?,
            close_on_shutdown: close?,
        })
    }
}

#[derive(Debug, Clone)]
pub struct AppConfig {
    pub http: HttpConfig,
    pub ws: WsConfig,
    pub db: db::Config,
    pub orders: orders::Config,
    pub payments: payments::Config,
    pub acmepay: acmepay::Config,
}

impl AppConfig {
    /// Every owner reads its section; the problems of all sections come back together.
    pub fn load(vars: &Vars) -> Result<Self, ConfigErrors> {
        let mut r = Reader::new(vars);
        let http = HttpConfig::load(&mut r);
        let ws = WsConfig::load(&mut r);
        let db = db::Config::load(&mut r);
        let orders = orders::Config::load(&mut r);
        let payments = payments::Config::load(&mut r);
        let acmepay = acmepay::Config::load(&mut r);
        r.finish()?;
        let (Some(http), Some(ws), Some(db), Some(orders), Some(payments), Some(acmepay)) = (http, ws, db, orders, payments, acmepay) else {
            unreachable!("a section is None only after it recorded a problem")
        };
        Ok(Self {
            http,
            ws,
            db,
            orders,
            payments,
            acmepay,
        })
    }
}
