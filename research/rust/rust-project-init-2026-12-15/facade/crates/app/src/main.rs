//! Composition root: the only crate that names both `orders` and `inventory`,
//! and the only place where JSON (serde) appears.
use serde::Serialize;

/// Adapter: a local newtype, so implementing the foreign trait for it is allowed.
struct InventoryAdapter(inventory::Inventory);

impl orders::StockReserver for InventoryAdapter {
    fn reserve(&mut self, sku: &str, quantity: u32) -> Result<(), String> {
        self.0.take(sku, quantity).map(|_left| ()).map_err(|e| e.to_string())
    }
}

#[cfg(feature = "direct-impl")]
impl orders::StockReserver for inventory::Inventory {
    fn reserve(&mut self, sku: &str, quantity: u32) -> Result<(), String> {
        self.take(sku, quantity).map(|_left| ()).map_err(|e| e.to_string())
    }
}

#[cfg(feature = "private-call")]
fn peek() -> &'static str {
    inventory::audit_log()
}

/// Transport DTO: the JSON contract. Field names here are the wire names.
#[derive(Serialize)]
struct OrderDto {
    id: u64,
    sku: String,
    qty: u32,
}

impl From<&orders::Order> for OrderDto {
    fn from(o: &orders::Order) -> Self {
        OrderDto { id: o.id, sku: o.sku.clone(), qty: o.quantity }
    }
}

fn to_json(o: &orders::Order) -> String {
    serde_json::to_string(&OrderDto::from(o)).expect("OrderDto serializes")
}

fn main() {
    let mut stock = InventoryAdapter(inventory::Inventory::with_stock(&[("A-1", 3)]));
    match orders::place_order(&mut stock, 1, "A-1", 2) {
        Ok(order) => println!("placed: {}", to_json(&order)),
        Err(e) => println!("refused: {e:?}"),
    }
    match orders::place_order(&mut stock, 2, "A-1", 2) {
        Ok(order) => println!("placed: {}", to_json(&order)),
        Err(e) => println!("refused: {e:?}"),
    }
    println!("A-1 left: {}", stock.0.level("A-1"));
}

#[cfg(test)]
mod tests {
    #[test]
    fn wire_format_is_stable() {
        let order = orders::Order { id: 7, sku: "B-2".into(), quantity: 4 };
        assert_eq!(super::to_json(&order), r#"{"id":7,"sku":"B-2","qty":4}"#);
    }
}
