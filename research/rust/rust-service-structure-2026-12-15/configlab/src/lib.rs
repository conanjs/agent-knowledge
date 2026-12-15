//! A limit read from configuration, in two designs: a process-wide static,
//! and a value handed in by the caller.
use std::sync::OnceLock;

// ---- design 1: a global static, initialised on first use ----------------------

static MAX_QUANTITY: OnceLock<u32> = OnceLock::new();

/// Reads `ORDERS_MAX_QUANTITY` the first time anyone asks, then never again.
pub fn global_max_quantity() -> u32 {
    *MAX_QUANTITY.get_or_init(|| std::env::var("ORDERS_MAX_QUANTITY").ok().and_then(|v| v.parse().ok()).unwrap_or(100))
}

/// What a test would call to choose its own value. Only the first call in a
/// process has any effect: a `OnceLock` can be set once.
pub fn set_global_max_quantity(n: u32) -> bool {
    MAX_QUANTITY.set(n).is_ok()
}

pub fn accepts_global(quantity: u32) -> bool {
    quantity <= global_max_quantity()
}

// ---- design 2: the value is a parameter ----------------------------------------

pub struct OrdersConfig {
    pub max_quantity: u32,
}

pub fn accepts(cfg: &OrdersConfig, quantity: u32) -> bool {
    quantity <= cfg.max_quantity
}
