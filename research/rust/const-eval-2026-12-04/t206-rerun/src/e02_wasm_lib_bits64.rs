// T-206 counter-case to ../src/c05b_wasm_lib.rs: the same assertion with 64 instead of 32.
// Built for wasm32-unknown-unknown it should fail, which shows the assertion is evaluated for that target.
#![no_std]
pub const MAX: usize = usize::MAX;
pub const _: () = assert!(usize::BITS == 64);
