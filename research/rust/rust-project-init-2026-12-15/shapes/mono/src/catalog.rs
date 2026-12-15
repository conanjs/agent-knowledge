//! Domain `catalog` (generated).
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

entities!(Cat0, Cat1, Cat2, Cat3, Cat4, Cat5, Cat6, Cat7, Cat8, Cat9, Cat10, Cat11, Cat12, Cat13, Cat14, Cat15, Cat16, Cat17, Cat18, Cat19, Cat20, Cat21, Cat22, Cat23, Cat24, Cat25, Cat26, Cat27, Cat28, Cat29, Cat30, Cat31, Cat32, Cat33, Cat34, Cat35, Cat36, Cat37, Cat38, Cat39, Cat40, Cat41, Cat42, Cat43, Cat44, Cat45, Cat46, Cat47, Cat48, Cat49, Cat50, Cat51, Cat52, Cat53, Cat54, Cat55, Cat56, Cat57, Cat58, Cat59);

pub fn touch_point() -> u64 { 0 }

pub fn api_point(x: u64) -> u64 { x }

pub fn total() -> u64 {
    let own = Cat0::batch_score(3)
        + Cat1::batch_score(3)
        + Cat2::batch_score(3)
        + Cat3::batch_score(3)
        + Cat4::batch_score(3)
        + Cat5::batch_score(3)
        + Cat6::batch_score(3)
        + Cat7::batch_score(3)
        + Cat8::batch_score(3)
        + Cat9::batch_score(3)
        + Cat10::batch_score(3)
        + Cat11::batch_score(3)
        + Cat12::batch_score(3)
        + Cat13::batch_score(3)
        + Cat14::batch_score(3)
        + Cat15::batch_score(3)
        + Cat16::batch_score(3)
        + Cat17::batch_score(3)
        + Cat18::batch_score(3)
        + Cat19::batch_score(3)
        + Cat20::batch_score(3)
        + Cat21::batch_score(3)
        + Cat22::batch_score(3)
        + Cat23::batch_score(3)
        + Cat24::batch_score(3)
        + Cat25::batch_score(3)
        + Cat26::batch_score(3)
        + Cat27::batch_score(3)
        + Cat28::batch_score(3)
        + Cat29::batch_score(3)
        + Cat30::batch_score(3)
        + Cat31::batch_score(3)
        + Cat32::batch_score(3)
        + Cat33::batch_score(3)
        + Cat34::batch_score(3)
        + Cat35::batch_score(3)
        + Cat36::batch_score(3)
        + Cat37::batch_score(3)
        + Cat38::batch_score(3)
        + Cat39::batch_score(3)
        + Cat40::batch_score(3)
        + Cat41::batch_score(3)
        + Cat42::batch_score(3)
        + Cat43::batch_score(3)
        + Cat44::batch_score(3)
        + Cat45::batch_score(3)
        + Cat46::batch_score(3)
        + Cat47::batch_score(3)
        + Cat48::batch_score(3)
        + Cat49::batch_score(3)
        + Cat50::batch_score(3)
        + Cat51::batch_score(3)
        + Cat52::batch_score(3)
        + Cat53::batch_score(3)
        + Cat54::batch_score(3)
        + Cat55::batch_score(3)
        + Cat56::batch_score(3)
        + Cat57::batch_score(3)
        + Cat58::batch_score(3)
        + Cat59::batch_score(3);
    own + touch_point() + crate::kernel::touch_point()
}
