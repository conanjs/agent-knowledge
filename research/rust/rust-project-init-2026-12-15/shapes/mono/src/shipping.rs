//! Domain `shipping` (generated).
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

entities!(Shi0, Shi1, Shi2, Shi3, Shi4, Shi5, Shi6, Shi7, Shi8, Shi9, Shi10, Shi11, Shi12, Shi13, Shi14, Shi15, Shi16, Shi17, Shi18, Shi19, Shi20, Shi21, Shi22, Shi23, Shi24, Shi25, Shi26, Shi27, Shi28, Shi29, Shi30, Shi31, Shi32, Shi33, Shi34, Shi35, Shi36, Shi37, Shi38, Shi39, Shi40, Shi41, Shi42, Shi43, Shi44, Shi45, Shi46, Shi47, Shi48, Shi49, Shi50, Shi51, Shi52, Shi53, Shi54, Shi55, Shi56, Shi57, Shi58, Shi59);

pub fn touch_point() -> u64 { 0 }

pub fn api_point(x: u64) -> u64 { x }

pub fn total() -> u64 {
    let own = Shi0::batch_score(3)
        + Shi1::batch_score(3)
        + Shi2::batch_score(3)
        + Shi3::batch_score(3)
        + Shi4::batch_score(3)
        + Shi5::batch_score(3)
        + Shi6::batch_score(3)
        + Shi7::batch_score(3)
        + Shi8::batch_score(3)
        + Shi9::batch_score(3)
        + Shi10::batch_score(3)
        + Shi11::batch_score(3)
        + Shi12::batch_score(3)
        + Shi13::batch_score(3)
        + Shi14::batch_score(3)
        + Shi15::batch_score(3)
        + Shi16::batch_score(3)
        + Shi17::batch_score(3)
        + Shi18::batch_score(3)
        + Shi19::batch_score(3)
        + Shi20::batch_score(3)
        + Shi21::batch_score(3)
        + Shi22::batch_score(3)
        + Shi23::batch_score(3)
        + Shi24::batch_score(3)
        + Shi25::batch_score(3)
        + Shi26::batch_score(3)
        + Shi27::batch_score(3)
        + Shi28::batch_score(3)
        + Shi29::batch_score(3)
        + Shi30::batch_score(3)
        + Shi31::batch_score(3)
        + Shi32::batch_score(3)
        + Shi33::batch_score(3)
        + Shi34::batch_score(3)
        + Shi35::batch_score(3)
        + Shi36::batch_score(3)
        + Shi37::batch_score(3)
        + Shi38::batch_score(3)
        + Shi39::batch_score(3)
        + Shi40::batch_score(3)
        + Shi41::batch_score(3)
        + Shi42::batch_score(3)
        + Shi43::batch_score(3)
        + Shi44::batch_score(3)
        + Shi45::batch_score(3)
        + Shi46::batch_score(3)
        + Shi47::batch_score(3)
        + Shi48::batch_score(3)
        + Shi49::batch_score(3)
        + Shi50::batch_score(3)
        + Shi51::batch_score(3)
        + Shi52::batch_score(3)
        + Shi53::batch_score(3)
        + Shi54::batch_score(3)
        + Shi55::batch_score(3)
        + Shi56::batch_score(3)
        + Shi57::batch_score(3)
        + Shi58::batch_score(3)
        + Shi59::batch_score(3);
    own + touch_point() + crate::kernel::touch_point() + crate::orders::total()
}
