fn main() {
    let total = catalog::total() + inventory::total() + payments::total() + orders::total() + shipping::total() + billing::total();
    println!("grand total {total}");
}
