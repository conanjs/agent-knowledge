use std::collections::HashMap;
use std::sync::{LazyLock, Mutex, OnceLock, RwLock};
static LOG: Mutex<Vec<String>> = Mutex::new(Vec::new());
static FLAG: RwLock<Option<String>> = RwLock::new(None);
static TABLE: LazyLock<HashMap<&'static str, u32>> = LazyLock::new(|| HashMap::from([("a", 1), ("b", 2)]));
static CONFIG: OnceLock<String> = OnceLock::new();
fn main() {
    LOG.lock().unwrap().push("ok".into());
    *FLAG.write().unwrap() = Some("on".into());
    CONFIG.get_or_init(|| "from env".into());
    println!("{:?} {:?} {:?} {:?}", LOG.lock().unwrap(), FLAG.read().unwrap(), TABLE.get("b"), CONFIG.get());
}
