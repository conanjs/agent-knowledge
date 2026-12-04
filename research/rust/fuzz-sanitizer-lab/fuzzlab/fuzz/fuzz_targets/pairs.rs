#![no_main]

use libfuzzer_sys::fuzz_target;

fuzz_target!(|data: &[u8]| {
    // black_box keeps the optimizer from deleting a call whose result is unused.
    std::hint::black_box(fuzzlab::sum_pairs(data));
});
