#[derive(Debug, Clone)]
pub struct Order {
    pub id: i64,
    pub sku: String,
    pub quantity: i64,
}

impl Order {
    pub fn line(&self) -> String {
        format!("order {}: {} x {}", self.id, self.quantity, self.sku)
    }
}
