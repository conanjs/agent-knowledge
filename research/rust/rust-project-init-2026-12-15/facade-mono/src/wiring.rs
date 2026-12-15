//! Inside one crate the trait and the type are both local: no adapter needed.
impl crate::orders::StockReserver for crate::inventory::Inventory {
    fn reserve(&mut self, sku: &str, quantity: u32) -> Result<(), String> {
        self.take(sku, quantity).map(|_left| ())
    }
}
