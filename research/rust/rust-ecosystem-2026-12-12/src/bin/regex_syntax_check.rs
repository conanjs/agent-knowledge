// regex rejects look-around and backreferences at Regex::new (added 2026-12-12).
fn main() {
    for pat in [r"foo(?=bar)", r"(?<=x)y", r"(a)\1"] {
        match regex::Regex::new(pat) {
            Ok(_) => println!("{pat:<12} -> Ok"),
            Err(e) => println!("{pat:<12} -> Err: {}", e.to_string().lines().last().unwrap_or("")),
        }
    }
}
