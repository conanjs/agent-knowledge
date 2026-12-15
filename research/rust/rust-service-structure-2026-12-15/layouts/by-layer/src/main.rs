//! Layout by layer: the first split is technical. One business area (orders,
//! inventory) is spread over four folders.
mod handlers;
mod models;
mod repositories;
mod services;

fn main() {
    let mut db = repositories::Db::default();
    repositories::inventory::insert(&mut db, models::inventory::Item { sku: "A-1".into(), stock: 2 });
    println!("{}", handlers::inventory::take(&mut db, "A-1", 5));
    println!("{}", handlers::orders::create(&mut db, 1, "A-1", 5));
    println!("stock A-1 = {}", repositories::inventory::stock(&db, "A-1"));
}
