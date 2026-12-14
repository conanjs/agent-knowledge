#!/usr/bin/env bash
# The "What it does" and "Why" sections that Clippy 0.1.100 prints for each lint of the profile.
set -u
cd "$(dirname "$0")/../restriction"
for l in unwrap_used expect_used panic unwrap_in_result panic_in_result_fn indexing_slicing string_slice todo unimplemented unreachable \
         arithmetic_side_effects integer_division as_conversions float_arithmetic allow_attributes allow_attributes_without_reason dbg_macro deprecated_semver; do
  echo "======== $l"
  cargo +1.100.0 clippy --explain "$l" | awk '/^### Example/ {exit} {print}'
done
