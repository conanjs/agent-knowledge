// A Display impl that returns Err even though the Formatter did not fail.
use std::fmt;

struct Broken;

impl fmt::Display for Broken {
    fn fmt(&self, _f: &mut fmt::Formatter<'_>) -> fmt::Result {
        Err(fmt::Error)
    }
}

fn main() {
    std::panic::set_hook(Box::new(|info| eprintln!("panic: {}", info.payload_as_str().unwrap_or("?"))));
    let a = std::panic::catch_unwind(|| format!("{}", Broken));
    println!("format! returned Err from catch_unwind: {}", a.is_err());
    let b = std::panic::catch_unwind(|| Broken.to_string());
    println!("to_string returned Err from catch_unwind: {}", b.is_err());
    let mut s = String::new();
    let c = fmt::write(&mut s, format_args!("{}", Broken));
    println!("fmt::write returned {:?} (no panic)", c);
}
