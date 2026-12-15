/// True when this copy of `shared` was compiled with the `extra` feature.
pub fn extra_enabled() -> bool {
    cfg!(feature = "extra")
}
