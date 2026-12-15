use facade_mono::{inventory::Inventory, orders};

fn main() {
    let mut stock = Inventory::with_stock(&[("A-1", 3)]);
    let order = orders::place_order(&mut stock, 1, "A-1", 2).expect("in stock");
    println!("placed {order:?}; level after another such order: {}", stock.level_after(&order));
    println!("orders read: {}", orders::peek_inventory_internals());
}
