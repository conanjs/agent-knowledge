//! Code under test for the testing-toolchain lab.
use serde::Serialize;
use std::time::{SystemTime, UNIX_EPOCH};

/// Adds two numbers.
///
/// ```
/// assert_eq!(testing_lab::add(2, 2), 4);
/// ```
pub fn add(a: u32, b: u32) -> u32 {
    a + b
}

#[derive(Debug, Serialize)]
pub struct Line {
    pub sku: String,
    pub qty: u32,
    pub unit_cents: u64,
}

#[derive(Debug, Serialize)]
pub struct Invoice {
    pub id: String,
    pub created_at: u64,
    pub customer: String,
    pub lines: Vec<Line>,
    pub total_cents: u64,
}

/// Builds an invoice whose `id` and `created_at` change on every call.
pub fn build_invoice(customer: &str, lines: Vec<Line>) -> Invoice {
    let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap();
    let total_cents = lines.iter().map(|l| u64::from(l.qty) * l.unit_cents).sum();
    Invoice {
        id: format!("inv-{}", now.as_nanos()),
        created_at: now.as_secs(),
        customer: customer.to_owned(),
        lines,
        total_cents,
    }
}

/// Renders a plain-text receipt. `LAB_RECEIPT_V2=1` adds a footer line,
/// standing in for a code change that alters the output.
pub fn render_receipt(inv: &Invoice) -> String {
    let mut out = format!("Receipt for {}\n", inv.customer);
    for l in &inv.lines {
        out.push_str(&format!("{:<8} x{:<3} {:>8.2}\n", l.sku, l.qty, l.unit_cents as f64 / 100.0));
    }
    out.push_str(&format!("TOTAL {:>17.2}\n", inv.total_cents as f64 / 100.0));
    if std::env::var_os("LAB_RECEIPT_V2").is_some() {
        out.push_str("Thank you!\n");
    }
    out
}

#[cfg_attr(test, mockall::automock)]
pub trait UserRepo {
    fn find(&self, id: u32) -> Option<String>;
    fn save(&mut self, id: u32, name: &str) -> bool;
}

#[cfg_attr(test, mockall::automock)]
pub trait Audit {
    fn record(&self, event: &str);
}

#[cfg_attr(test, mockall::automock)]
#[allow(async_fn_in_trait)] // test-only trait; no Send bound needed
pub trait Fetcher {
    async fn fetch(&self, key: u32) -> String;
}

/// Renames a user: looks it up, saves it, then records an audit event.
pub fn rename(repo: &mut dyn UserRepo, audit: &dyn Audit, id: u32, name: &str) -> Result<(), String> {
    if repo.find(id).is_none() {
        return Err(format!("user {id} not found"));
    }
    if !repo.save(id, name) {
        return Err("save failed".into());
    }
    audit.record("renamed");
    Ok(())
}

pub async fn shout(f: &impl Fetcher, key: u32) -> String {
    f.fetch(key).await.to_uppercase()
}

#[cfg(test)]
mod tests {
    use super::*;
    use mockall::{Sequence, predicate::eq};
    use std::future::Future;
    use std::pin::pin;
    use std::task::{Context, Poll, Waker};

    fn block_on<F: Future>(f: F) -> F::Output {
        let mut f = pin!(f);
        match f.as_mut().poll(&mut Context::from_waker(Waker::noop())) {
            Poll::Ready(v) => v,
            Poll::Pending => panic!("mock future was pending"),
        }
    }

    #[test]
    fn rename_saves_and_audits() {
        let mut repo = MockUserRepo::new();
        repo.expect_find().with(eq(7)).times(1).returning(|_| Some("ana".into()));
        repo.expect_save().withf(|id, name| *id == 7 && name == "bob").times(1).returning(|_, _| true);
        let mut audit = MockAudit::new();
        audit.expect_record().with(eq("renamed")).times(1).return_const(());
        assert_eq!(rename(&mut repo, &audit, 7, "bob"), Ok(()));
    }

    #[test]
    fn rename_in_order() {
        let mut seq = Sequence::new();
        let mut repo = MockUserRepo::new();
        let mut audit = MockAudit::new();
        repo.expect_find().times(1).in_sequence(&mut seq).returning(|_| Some("ana".into()));
        repo.expect_save().times(1).in_sequence(&mut seq).returning(|_, _| true);
        audit.expect_record().times(1).in_sequence(&mut seq).return_const(());
        assert_eq!(rename(&mut repo, &audit, 1, "x"), Ok(()));
    }

    #[test]
    fn async_trait_mock() {
        let mut f = MockFetcher::new();
        f.expect_fetch().with(eq(3)).returning(|_| "hi".to_string());
        assert_eq!(block_on(shout(&f, 3)), "HI");
    }

    // The three tests below fail on purpose; run them with `-- --ignored`
    // to read mockall's failure messages.
    #[test]
    #[ignore]
    fn fail_unexpected_argument() {
        let mut repo = MockUserRepo::new();
        repo.expect_find().with(eq(7)).returning(|_| Some("ana".into()));
        let audit = MockAudit::new();
        let _ = rename(&mut repo, &audit, 8, "bob");
    }

    #[test]
    #[ignore]
    fn fail_called_too_few_times() {
        let mut repo = MockUserRepo::new();
        repo.expect_find().returning(|_| None);
        repo.expect_save().times(1).returning(|_, _| true);
        let audit = MockAudit::new();
        let _ = rename(&mut repo, &audit, 7, "bob"); // find returns None: save never called
    }

    #[test]
    #[ignore]
    fn fail_sequence_violation() {
        let mut seq = Sequence::new();
        let mut repo = MockUserRepo::new();
        let mut audit = MockAudit::new();
        audit.expect_record().times(1).in_sequence(&mut seq).return_const(());
        repo.expect_find().times(1).in_sequence(&mut seq).returning(|_| Some("ana".into()));
        repo.expect_save().times(1).in_sequence(&mut seq).returning(|_, _| true);
        let _ = rename(&mut repo, &audit, 1, "x");
    }
}
