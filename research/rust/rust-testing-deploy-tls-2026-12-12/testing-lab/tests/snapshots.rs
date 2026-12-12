//! insta snapshot tests.
use testing_lab::{Line, build_invoice, render_receipt};

fn lines() -> Vec<Line> {
    vec![
        Line { sku: "BOLT-10".into(), qty: 4, unit_cents: 125 },
        Line { sku: "NUT-10".into(), qty: 4, unit_cents: 40 },
    ]
}

#[test]
fn receipt_text() {
    insta::assert_snapshot!(render_receipt(&build_invoice("ACME", lines())));
}

#[test]
fn lines_debug() {
    insta::assert_debug_snapshot!(lines());
}

#[test]
fn invoice_json_redacted() {
    insta::assert_json_snapshot!(build_invoice("ACME", lines()), {
        ".id" => "[id]",
        ".created_at" => "[timestamp]",
    });
}
