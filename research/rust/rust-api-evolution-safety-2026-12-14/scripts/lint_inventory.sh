#!/usr/bin/env bash
# Checks that every lint the docs name exists in the installed tools, with its default level and group.
# Clippy 0.1.100 from the 1.100.0 toolchain (clippy-driver -W help); rustc 1.100.1 (rustc -W help).
set -u
cd "$(dirname "$0")/.."
help_clippy=$(clippy-driver +1.100.0 -W help 2>/dev/null)
help_rustc=$(rustc +stable -W help 2>/dev/null)
group_of() { # $1 = clippy::dash-name
  printf '%s\n' "$help_clippy" | awk -v n="$1" '/^Lint groups loaded by this crate/ {g=1} g && $1 ~ /^clippy::/ { for (i=2;i<=NF;i++) { x=$i; sub(/,$/,"",x); if (x==n) print $1 } }' | sed 's/^clippy:://'
}
echo "== Clippy lints (name, default level, group)"
for l in unwrap_used expect_used panic unwrap_in_result panic_in_result_fn indexing_slicing string_slice todo unimplemented unreachable \
         arithmetic_side_effects integer_division as_conversions float_arithmetic allow_attributes allow_attributes_without_reason \
         dbg_macro deprecated_semver undocumented_unsafe_blocks missing_safety_doc missing_panics_doc integer_arithmetic; do
  d=${l//_/-}
  lvl=$(printf '%s\n' "$help_clippy" | awk -v n="clippy::$d" '$1==n {print $2; exit}')
  if [ -n "$lvl" ]; then echo "$l	$lvl	$(group_of "clippy::$d" | tr '\n' ' ')"; else echo "$l	NOT IN THIS CLIPPY"; fi
done
echo "== rustc lints (name, default level)"
for l in deprecated deprecated_in_future useless_deprecated unfulfilled_lint_expectations renamed_and_removed_lints unsafe_code; do
  d=${l//_/-}
  lvl=$(printf '%s\n' "$help_rustc" | awk -v n="$d" '$1==n {print $2; exit}')
  echo "$l	${lvl:-NOT IN THIS RUSTC}"
done
echo "== Clippy and rustc lint names containing todo or fixme"
printf '%s\n%s\n' "$help_clippy" "$help_rustc" | awk '$2 ~ /^(allow|warn|deny|forbid)$/ && tolower($1) ~ /todo|fixme/ {print $1, $2}' | sort -u
echo "== Clippy lint groups and how many lints each has"
printf '%s\n' "$help_clippy" | awk '/^Lint groups loaded by this crate/ {g=1} g && $1 ~ /^clippy::/ {print $1, NF-1}'
