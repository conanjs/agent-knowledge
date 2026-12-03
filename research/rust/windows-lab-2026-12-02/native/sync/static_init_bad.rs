use std::collections::HashMap;
use std::sync::Mutex;
static TABLE: Mutex<HashMap<String, u32>> = Mutex::new(HashMap::new());
fn main() { TABLE.lock().unwrap().insert("a".into(), 1); }
