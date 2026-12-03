// Expected: warning refining_impl_trait when an impl names a more specific type than the trait.
use std::fmt::Debug;
pub trait Describe { fn describe(&self) -> impl Debug; }
pub struct N(pub u32);
impl Describe for N { fn describe(&self) -> String { format!("N({})", self.0) } }
fn main() { println!("{:?}", N(4).describe()); }
