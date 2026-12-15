//! Domain `inventory` (generated).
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

entities!(Inv0, Inv1, Inv2, Inv3, Inv4, Inv5, Inv6, Inv7, Inv8, Inv9, Inv10, Inv11, Inv12, Inv13, Inv14, Inv15, Inv16, Inv17, Inv18, Inv19, Inv20, Inv21, Inv22, Inv23, Inv24, Inv25, Inv26, Inv27, Inv28, Inv29, Inv30, Inv31, Inv32, Inv33, Inv34, Inv35, Inv36, Inv37, Inv38, Inv39, Inv40, Inv41, Inv42, Inv43, Inv44, Inv45, Inv46, Inv47, Inv48, Inv49, Inv50, Inv51, Inv52, Inv53, Inv54, Inv55, Inv56, Inv57, Inv58, Inv59);

pub fn touch_point() -> u64 { 0 }

pub fn api_point(x: u64) -> u64 { x }

pub fn total() -> u64 {
    let own = Inv0::batch_score(3)
        + Inv1::batch_score(3)
        + Inv2::batch_score(3)
        + Inv3::batch_score(3)
        + Inv4::batch_score(3)
        + Inv5::batch_score(3)
        + Inv6::batch_score(3)
        + Inv7::batch_score(3)
        + Inv8::batch_score(3)
        + Inv9::batch_score(3)
        + Inv10::batch_score(3)
        + Inv11::batch_score(3)
        + Inv12::batch_score(3)
        + Inv13::batch_score(3)
        + Inv14::batch_score(3)
        + Inv15::batch_score(3)
        + Inv16::batch_score(3)
        + Inv17::batch_score(3)
        + Inv18::batch_score(3)
        + Inv19::batch_score(3)
        + Inv20::batch_score(3)
        + Inv21::batch_score(3)
        + Inv22::batch_score(3)
        + Inv23::batch_score(3)
        + Inv24::batch_score(3)
        + Inv25::batch_score(3)
        + Inv26::batch_score(3)
        + Inv27::batch_score(3)
        + Inv28::batch_score(3)
        + Inv29::batch_score(3)
        + Inv30::batch_score(3)
        + Inv31::batch_score(3)
        + Inv32::batch_score(3)
        + Inv33::batch_score(3)
        + Inv34::batch_score(3)
        + Inv35::batch_score(3)
        + Inv36::batch_score(3)
        + Inv37::batch_score(3)
        + Inv38::batch_score(3)
        + Inv39::batch_score(3)
        + Inv40::batch_score(3)
        + Inv41::batch_score(3)
        + Inv42::batch_score(3)
        + Inv43::batch_score(3)
        + Inv44::batch_score(3)
        + Inv45::batch_score(3)
        + Inv46::batch_score(3)
        + Inv47::batch_score(3)
        + Inv48::batch_score(3)
        + Inv49::batch_score(3)
        + Inv50::batch_score(3)
        + Inv51::batch_score(3)
        + Inv52::batch_score(3)
        + Inv53::batch_score(3)
        + Inv54::batch_score(3)
        + Inv55::batch_score(3)
        + Inv56::batch_score(3)
        + Inv57::batch_score(3)
        + Inv58::batch_score(3)
        + Inv59::batch_score(3);
    own + touch_point() + crate::kernel::touch_point()
}
