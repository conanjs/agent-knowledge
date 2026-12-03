// Expected: warning async_fn_in_trait for a public trait (built as a library).
pub trait PubStore { async fn get(&self, key: u32) -> String; }
