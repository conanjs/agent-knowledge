//! Domain `orders` (generated).
use crate::kernel::{sum_by, Id, Money};

macro_rules! entities {
    ($($name:ident),*) => { $(
        #[derive(Debug, Clone, PartialEq)]
        pub struct $name { pub id: Id, pub qty: u32, pub price: Money, pub tags: Vec<String> }

        impl $name {
            pub fn new(id: u64) -> Self {
                Self { id: Id(id), qty: (id % 17) as u32, price: Money::from_cents(id * 3),
                       tags: (0..(id % 5)).map(|t| format!("{}-{}", stringify!($name), t)).collect() }
            }
            pub fn score(&self) -> u64 {
                self.tags.iter().map(|t| t.len() as u64)
                    .chain(std::iter::once(u64::from(self.qty)))
                    .filter(|x| x % 3 != 1).map(|x| x * 7).sum::<u64>() + self.price.cents()
            }
            pub fn describe(&self) -> String {
                format!("{} {:?} {} {:?}", stringify!($name), self.id, self.score(), self.tags)
            }
            pub fn group(items: &[Self]) -> std::collections::BTreeMap<u32, Vec<Self>> {
                let mut m = std::collections::BTreeMap::new();
                for it in items { m.entry(it.qty).or_insert_with(Vec::new).push(it.clone()); }
                m
            }
            pub fn batch_score(n: u64) -> u64 {
                let v: Vec<Self> = (0..n).map(Self::new).collect();
                sum_by(&v, |e| e.score()) + Self::group(&v).len() as u64
                    + v.iter().map(|e| e.describe().len() as u64).max().unwrap_or(0)
            }
        }
    )* };
}

entities!(Ord0, Ord1, Ord2, Ord3, Ord4, Ord5, Ord6, Ord7, Ord8, Ord9, Ord10, Ord11, Ord12, Ord13, Ord14, Ord15, Ord16, Ord17, Ord18, Ord19, Ord20, Ord21, Ord22, Ord23, Ord24, Ord25, Ord26, Ord27, Ord28, Ord29, Ord30, Ord31, Ord32, Ord33, Ord34, Ord35, Ord36, Ord37, Ord38, Ord39, Ord40, Ord41, Ord42, Ord43, Ord44, Ord45, Ord46, Ord47, Ord48, Ord49, Ord50, Ord51, Ord52, Ord53, Ord54, Ord55, Ord56, Ord57, Ord58, Ord59);

pub fn touch_point() -> u64 { 0 }

pub fn api_point(x: u64) -> u64 { x }

pub fn total() -> u64 {
    let own = Ord0::batch_score(3)
        + Ord1::batch_score(3)
        + Ord2::batch_score(3)
        + Ord3::batch_score(3)
        + Ord4::batch_score(3)
        + Ord5::batch_score(3)
        + Ord6::batch_score(3)
        + Ord7::batch_score(3)
        + Ord8::batch_score(3)
        + Ord9::batch_score(3)
        + Ord10::batch_score(3)
        + Ord11::batch_score(3)
        + Ord12::batch_score(3)
        + Ord13::batch_score(3)
        + Ord14::batch_score(3)
        + Ord15::batch_score(3)
        + Ord16::batch_score(3)
        + Ord17::batch_score(3)
        + Ord18::batch_score(3)
        + Ord19::batch_score(3)
        + Ord20::batch_score(3)
        + Ord21::batch_score(3)
        + Ord22::batch_score(3)
        + Ord23::batch_score(3)
        + Ord24::batch_score(3)
        + Ord25::batch_score(3)
        + Ord26::batch_score(3)
        + Ord27::batch_score(3)
        + Ord28::batch_score(3)
        + Ord29::batch_score(3)
        + Ord30::batch_score(3)
        + Ord31::batch_score(3)
        + Ord32::batch_score(3)
        + Ord33::batch_score(3)
        + Ord34::batch_score(3)
        + Ord35::batch_score(3)
        + Ord36::batch_score(3)
        + Ord37::batch_score(3)
        + Ord38::batch_score(3)
        + Ord39::batch_score(3)
        + Ord40::batch_score(3)
        + Ord41::batch_score(3)
        + Ord42::batch_score(3)
        + Ord43::batch_score(3)
        + Ord44::batch_score(3)
        + Ord45::batch_score(3)
        + Ord46::batch_score(3)
        + Ord47::batch_score(3)
        + Ord48::batch_score(3)
        + Ord49::batch_score(3)
        + Ord50::batch_score(3)
        + Ord51::batch_score(3)
        + Ord52::batch_score(3)
        + Ord53::batch_score(3)
        + Ord54::batch_score(3)
        + Ord55::batch_score(3)
        + Ord56::batch_score(3)
        + Ord57::batch_score(3)
        + Ord58::batch_score(3)
        + Ord59::batch_score(3);
    own + touch_point() + crate::kernel::touch_point() + crate::inventory::total() + crate::payments::total()
}
