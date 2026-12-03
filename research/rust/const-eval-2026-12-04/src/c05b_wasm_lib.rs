// Built for wasm32-unknown-unknown: needs that target's `core`, which is not installed here.
#![no_std]
pub const MAX: usize = usize::MAX;
pub const _: () = assert!(usize::BITS == 32);
