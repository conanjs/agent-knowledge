// Generates tests-layout/split (20 files directly in tests/) and
// tests-layout/single (the same 20 files as modules of tests/it/main.rs).
// Both packages have the same library, which uses serde_json, so every test
// executable links it. Run: node scripts/gen_tests_layout.mjs
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const lab = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILES = 20, TESTS = 5;
const lib = `//! Encodes numbers as small JSON documents.
pub const REV: u32 = 0;

pub fn encode(n: u64) -> String {
    serde_json::json!({ "n": n, "square": n * n, "rev": REV }).to_string()
}

pub fn decode(s: &str) -> Option<u64> {
    let v: serde_json::Value = serde_json::from_str(s).ok()?;
    v.get("n")?.as_u64()
}

#[cfg(test)]
mod tests {
    #[test]
    fn round_trip() {
        assert_eq!(super::decode(&super::encode(3)), Some(3));
    }
}
`;
function testFile(i) {
  let s = `// Test group ${i}: ${TESTS} tests that use the public API.\n`;
  for (let t = 0; t < TESTS; t++) {
    const n = i * 100 + t;
    s += `\n#[test]\nfn group_${i}_case_${t}() {\n    let doc = tlayout::encode(${n});\n    assert!(doc.contains("\\"square\\":${n * n}"));\n    assert_eq!(tlayout::decode(&doc), Some(${n}));\n}\n`;
  }
  return s;
}
const pad = (i) => String(i).padStart(2, "0");
for (const layout of ["split", "single"]) {
  const root = join(lab, "tests-layout", layout);
  rmSync(join(root, "src"), { recursive: true, force: true });
  rmSync(join(root, "tests"), { recursive: true, force: true });
  mkdirSync(join(root, "src"), { recursive: true });
  writeFileSync(join(root, "Cargo.toml"),
    `[package]\nname = "tlayout"\nversion = "0.1.0"\nedition = "2024"\npublish = false\n\n[dependencies]\nserde_json = "1.0.157"\n`);
  writeFileSync(join(root, "src", "lib.rs"), lib);
  if (layout === "split") {
    mkdirSync(join(root, "tests"), { recursive: true });
    for (let i = 1; i <= FILES; i++) writeFileSync(join(root, "tests", `t${pad(i)}.rs`), testFile(i));
  } else {
    const dir = join(root, "tests", "it");
    mkdirSync(dir, { recursive: true });
    let main = "// One integration-test crate: Cargo builds tests/it/main.rs as the target `it`.\n";
    for (let i = 1; i <= FILES; i++) {
      main += `mod t${pad(i)};\n`;
      writeFileSync(join(dir, `t${pad(i)}.rs`), testFile(i));
    }
    writeFileSync(join(dir, "main.rs"), main);
  }
}
console.log("generated tests-layout/split and tests-layout/single");
