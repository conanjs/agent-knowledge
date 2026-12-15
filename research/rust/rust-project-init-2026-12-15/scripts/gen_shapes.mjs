// Generates the same service code in two shapes:
//   shapes/mono : one package, one library crate with a module per domain, plus src/main.rs
//   shapes/ws   : a virtual workspace with a crate per domain plus an `app` binary crate
// Each domain declares ENT entity structs through a macro (so the source stays
// small while the compiler still has real work), a `touch_point()` whose body
// the experiment edits, an unused `api_point()` whose signature it edits, and a
// `total()` that calls the domains it depends on.
// Run: node scripts/gen_shapes.mjs
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const lab = join(dirname(fileURLToPath(import.meta.url)), "..");
const ENT = 60;
// domain -> domains it calls (besides kernel)
const deps = {
  catalog: [], inventory: [], payments: [],
  orders: ["inventory", "payments"], shipping: ["orders"], billing: ["payments"],
};
const domains = Object.keys(deps);
const cap = (s) => s[0].toUpperCase() + s.slice(1);

const kernelBody = `//! Shared kernel: value types every domain uses (generated).
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct Id(pub u64);

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub struct Money(u64);

impl Money {
    pub fn from_cents(c: u64) -> Self { Money(c) }
    pub fn cents(self) -> u64 { self.0 }
}

pub fn sum_by<T, F: Fn(&T) -> u64>(items: &[T], f: F) -> u64 {
    items.iter().map(f).fold(0u64, |a, b| a.wrapping_add(b))
}

pub fn touch_point() -> u64 { 0 }

pub fn api_point(x: u64) -> u64 { x }
`;

function domainBody(name, kernelPath, depPath) {
  const P = cap(name).slice(0, 3);
  const ents = Array.from({ length: ENT }, (_, i) => `${P}${i}`);
  const calls = deps[name].map((d) => `${depPath(d)}::total()`).join(" + ");
  return `//! Domain \`${name}\` (generated).
use ${kernelPath}::{sum_by, Id, Money};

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

entities!(${ents.join(", ")});

pub fn touch_point() -> u64 { 0 }

pub fn api_point(x: u64) -> u64 { x }

pub fn total() -> u64 {
    let own = ${ents.map((e) => `${e}::batch_score(3)`).join("\n        + ")};
    own + touch_point() + ${kernelPath}::touch_point()${calls ? " + " + calls : ""}
}
`;
}

// ---- mono
const mono = join(lab, "shapes", "mono");
rmSync(join(mono, "src"), { recursive: true, force: true });
mkdirSync(join(mono, "src"), { recursive: true });
writeFileSync(join(mono, "Cargo.toml"),
  `[package]\nname = "shop-mono"\nversion = "0.1.0"\nedition = "2024"\npublish = false\n\n[workspace]\n`);
writeFileSync(join(mono, "src", "lib.rs"),
  `//! One crate, one module per domain (generated).\npub mod kernel;\n${domains.map((d) => `pub mod ${d};`).join("\n")}\n\npub fn grand_total() -> u64 {\n    ${domains.map((d) => `${d}::total()`).join(" + ")}\n}\n`);
writeFileSync(join(mono, "src", "main.rs"), `fn main() {\n    println!("grand total {}", shop_mono::grand_total());\n}\n`);
writeFileSync(join(mono, "src", "kernel.rs"), kernelBody);
for (const d of domains) writeFileSync(join(mono, "src", `${d}.rs`), domainBody(d, "crate::kernel", (x) => `crate::${x}`));

// ---- ws
const ws = join(lab, "shapes", "ws");
rmSync(join(ws, "crates"), { recursive: true, force: true });
mkdirSync(ws, { recursive: true });
writeFileSync(join(ws, "Cargo.toml"),
  `[workspace]\nresolver = "3"\nmembers = ["crates/*"]\n\n[workspace.package]\nversion = "0.1.0"\nedition = "2024"\npublish = false\n`);
const crate = (name, deps, body, file = "lib.rs") => {
  const dir = join(ws, "crates", name);
  mkdirSync(join(dir, "src"), { recursive: true });
  const depLines = deps.map((d) => `${d} = { path = "../${d}" }`).join("\n");
  writeFileSync(join(dir, "Cargo.toml"),
    `[package]\nname = "${name}"\nversion.workspace = true\nedition.workspace = true\npublish.workspace = true\n\n[dependencies]\n${depLines}\n`);
  writeFileSync(join(dir, "src", file), body);
};
crate("kernel", [], kernelBody);
for (const d of domains) crate(d, ["kernel", ...deps[d]], domainBody(d, "kernel", (x) => x));
crate("app", domains, `fn main() {\n    let total = ${domains.map((d) => `${d}::total()`).join(" + ")};\n    println!("grand total {total}");\n}\n`, "main.rs");
console.log("generated shapes/mono and shapes/ws");
