// T-203 claim 5b support: is the initializer of an unused static evaluated at all? It panics, so a
// failed build means the compiler ran it. Run after the main stage, in debug and -O.
const fn make_table_or_panic(fail: bool) -> [u32; 256] {
    if fail { panic!("the initializer of the unused static TABLE was evaluated"); }
    [0u32; 256]
}
static TABLE: [u32; 256] = make_table_or_panic(true);

fn main() {
    println!("TABLE is never read");
}
