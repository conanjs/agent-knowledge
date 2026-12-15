//! Layout by business area: the first split is the domain. Everything about
//! inventory is in src/inventory/, and its repository is a private module.
mod inventory;
mod orders;

/// Stands for the database.
#[derive(Default)]
pub struct Db {
    items: Vec<inventory::Item>,
    orders: Vec<orders::Order>,
}

fn main() {
    let mut db = Db::default();
    inventory::add(&mut db, "A-1", 2);
    println!("{}", inventory::handler::take(&mut db, "A-1", 5));
    println!("{}", orders::handler::create(&mut db, 1, "A-1", 5));
    println!("stock A-1 = {}", inventory::stock(&db, "A-1"));
}
