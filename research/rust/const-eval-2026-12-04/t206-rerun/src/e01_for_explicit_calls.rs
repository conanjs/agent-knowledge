// T-206: the two calls a `for` loop desugars to (Rust Reference, expr.loop.for.desugar), written out
// by hand in a const fn. Expected on rustc 1.100.1: E0015 for each, naming the trait method.
const fn sum(n: u32) -> u32 {
    let mut total = 0;
    let mut iter = IntoIterator::into_iter(0..n);
    while let Some(i) = Iterator::next(&mut iter) { total += i; }
    total
}
fn main() { println!("{}", sum(4)); }
