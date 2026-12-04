// A panicking const block in code that never runs: the Reference says it "may or may not" be evaluated.
fn main() {
    if false { const { panic!("evaluated anyway") }; }
    println!("built and ran");
}
