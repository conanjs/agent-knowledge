// Expected: compile error, a `for` loop calls IntoIterator/Iterator methods, which are not const.
const fn sum(n: u32) -> u32 {
    let mut total = 0;
    for i in 0..n { total += i; }
    total
}
fn main() { println!("{}", sum(4)); }
