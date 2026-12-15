//! Domain `payments` (generated).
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

entities!(Pay0, Pay1, Pay2, Pay3, Pay4, Pay5, Pay6, Pay7, Pay8, Pay9, Pay10, Pay11, Pay12, Pay13, Pay14, Pay15, Pay16, Pay17, Pay18, Pay19, Pay20, Pay21, Pay22, Pay23, Pay24, Pay25, Pay26, Pay27, Pay28, Pay29, Pay30, Pay31, Pay32, Pay33, Pay34, Pay35, Pay36, Pay37, Pay38, Pay39, Pay40, Pay41, Pay42, Pay43, Pay44, Pay45, Pay46, Pay47, Pay48, Pay49, Pay50, Pay51, Pay52, Pay53, Pay54, Pay55, Pay56, Pay57, Pay58, Pay59);

pub fn touch_point() -> u64 { 0 }

pub fn api_point(x: u64) -> u64 { x }

pub fn total() -> u64 {
    let own = Pay0::batch_score(3)
        + Pay1::batch_score(3)
        + Pay2::batch_score(3)
        + Pay3::batch_score(3)
        + Pay4::batch_score(3)
        + Pay5::batch_score(3)
        + Pay6::batch_score(3)
        + Pay7::batch_score(3)
        + Pay8::batch_score(3)
        + Pay9::batch_score(3)
        + Pay10::batch_score(3)
        + Pay11::batch_score(3)
        + Pay12::batch_score(3)
        + Pay13::batch_score(3)
        + Pay14::batch_score(3)
        + Pay15::batch_score(3)
        + Pay16::batch_score(3)
        + Pay17::batch_score(3)
        + Pay18::batch_score(3)
        + Pay19::batch_score(3)
        + Pay20::batch_score(3)
        + Pay21::batch_score(3)
        + Pay22::batch_score(3)
        + Pay23::batch_score(3)
        + Pay24::batch_score(3)
        + Pay25::batch_score(3)
        + Pay26::batch_score(3)
        + Pay27::batch_score(3)
        + Pay28::batch_score(3)
        + Pay29::batch_score(3)
        + Pay30::batch_score(3)
        + Pay31::batch_score(3)
        + Pay32::batch_score(3)
        + Pay33::batch_score(3)
        + Pay34::batch_score(3)
        + Pay35::batch_score(3)
        + Pay36::batch_score(3)
        + Pay37::batch_score(3)
        + Pay38::batch_score(3)
        + Pay39::batch_score(3)
        + Pay40::batch_score(3)
        + Pay41::batch_score(3)
        + Pay42::batch_score(3)
        + Pay43::batch_score(3)
        + Pay44::batch_score(3)
        + Pay45::batch_score(3)
        + Pay46::batch_score(3)
        + Pay47::batch_score(3)
        + Pay48::batch_score(3)
        + Pay49::batch_score(3)
        + Pay50::batch_score(3)
        + Pay51::batch_score(3)
        + Pay52::batch_score(3)
        + Pay53::batch_score(3)
        + Pay54::batch_score(3)
        + Pay55::batch_score(3)
        + Pay56::batch_score(3)
        + Pay57::batch_score(3)
        + Pay58::batch_score(3)
        + Pay59::batch_score(3);
    own + touch_point() + crate::kernel::touch_point()
}
