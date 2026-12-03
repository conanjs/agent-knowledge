#[non_exhaustive]
pub struct Config {
    pub port: u16,
    pub host: String,
}

#[non_exhaustive]
pub enum Mode {
    Fast,
    Safe,
    Paranoid,
}
