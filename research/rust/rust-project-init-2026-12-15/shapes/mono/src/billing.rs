//! Domain `billing` (generated).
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

entities!(Bil0, Bil1, Bil2, Bil3, Bil4, Bil5, Bil6, Bil7, Bil8, Bil9, Bil10, Bil11, Bil12, Bil13, Bil14, Bil15, Bil16, Bil17, Bil18, Bil19, Bil20, Bil21, Bil22, Bil23, Bil24, Bil25, Bil26, Bil27, Bil28, Bil29, Bil30, Bil31, Bil32, Bil33, Bil34, Bil35, Bil36, Bil37, Bil38, Bil39, Bil40, Bil41, Bil42, Bil43, Bil44, Bil45, Bil46, Bil47, Bil48, Bil49, Bil50, Bil51, Bil52, Bil53, Bil54, Bil55, Bil56, Bil57, Bil58, Bil59);

pub fn touch_point() -> u64 { 0 }

pub fn api_point(x: u64) -> u64 { x }

pub fn total() -> u64 {
    let own = Bil0::batch_score(3)
        + Bil1::batch_score(3)
        + Bil2::batch_score(3)
        + Bil3::batch_score(3)
        + Bil4::batch_score(3)
        + Bil5::batch_score(3)
        + Bil6::batch_score(3)
        + Bil7::batch_score(3)
        + Bil8::batch_score(3)
        + Bil9::batch_score(3)
        + Bil10::batch_score(3)
        + Bil11::batch_score(3)
        + Bil12::batch_score(3)
        + Bil13::batch_score(3)
        + Bil14::batch_score(3)
        + Bil15::batch_score(3)
        + Bil16::batch_score(3)
        + Bil17::batch_score(3)
        + Bil18::batch_score(3)
        + Bil19::batch_score(3)
        + Bil20::batch_score(3)
        + Bil21::batch_score(3)
        + Bil22::batch_score(3)
        + Bil23::batch_score(3)
        + Bil24::batch_score(3)
        + Bil25::batch_score(3)
        + Bil26::batch_score(3)
        + Bil27::batch_score(3)
        + Bil28::batch_score(3)
        + Bil29::batch_score(3)
        + Bil30::batch_score(3)
        + Bil31::batch_score(3)
        + Bil32::batch_score(3)
        + Bil33::batch_score(3)
        + Bil34::batch_score(3)
        + Bil35::batch_score(3)
        + Bil36::batch_score(3)
        + Bil37::batch_score(3)
        + Bil38::batch_score(3)
        + Bil39::batch_score(3)
        + Bil40::batch_score(3)
        + Bil41::batch_score(3)
        + Bil42::batch_score(3)
        + Bil43::batch_score(3)
        + Bil44::batch_score(3)
        + Bil45::batch_score(3)
        + Bil46::batch_score(3)
        + Bil47::batch_score(3)
        + Bil48::batch_score(3)
        + Bil49::batch_score(3)
        + Bil50::batch_score(3)
        + Bil51::batch_score(3)
        + Bil52::batch_score(3)
        + Bil53::batch_score(3)
        + Bil54::batch_score(3)
        + Bil55::batch_score(3)
        + Bil56::batch_score(3)
        + Bil57::batch_score(3)
        + Bil58::batch_score(3)
        + Bil59::batch_score(3);
    own + touch_point() + crate::kernel::touch_point() + crate::payments::total()
}
