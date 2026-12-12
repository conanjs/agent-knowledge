struct Guard<'a>(&'a str);
impl Drop for Guard<'_> {
    fn drop(&mut self) {
        println!("dropped {}", self.0);
    }
}

fn main() {
    println!("--- let _ = Guard vs let _g = Guard ---");
    let _ = Guard("underscore");
    let _g = Guard("named");
    println!("body running");

    println!("--- modern_flow ---");
    println!("None -> {}", lab_style::modern_flow(None));
    println!("Some(4) -> {}", lab_style::modern_flow(Some(4)));
    println!("Some(8) -> {}", lab_style::modern_flow(Some(8)));
}
