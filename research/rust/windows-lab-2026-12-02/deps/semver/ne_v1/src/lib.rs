#[non_exhaustive]
pub struct Config {
    pub port: u16,
}

#[non_exhaustive]
pub enum Mode {
    Fast,
    Safe,
}
