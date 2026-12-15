#!/usr/bin/env bash
# Review reruns: three points the first outputs left open.
# No container is needed. Run as: scripts/capture.sh review-rerun.txt scripts/review_rerun.sh
set -u
export RUSTUP_AUTO_INSTALL=0
cd "$(dirname "$0")/.."

echo "######## R1: the four loaders on the broken environment of S6, 6 runs: which problem does each report?"
r1=$(
  cd configlab || exit 1
  for i in 1 2 3 4 5 6; do
    echo "---- run $i"
    APP_HTTP__LISTEN=localhost:eighty APP_ORDERS__MAX_QUANTITY=many APP_HTTP_LISTEN=localhost:eighty APP_ORDERS_MAX_QUANTITY=many \
      cargo +stable run -q --locked --bin loaders 2>&1 | grep -E "^-- (config 0|figment|envy 0|clap)|^   error"
  done
)
echo "$r1"
echo "---- summary of the 6 runs"
echo "config named http.listen:          $(echo "$r1" | grep -c 'for key `http.listen`') run(s)"
echo "config named orders.max_quantity:  $(echo "$r1" | grep -c 'for key `orders.max_quantity`') run(s)"
echo "figment 'error count: 1':          $(echo "$r1" | grep -c 'error count: 1') run(s)"
echo "figment named HTTP.LISTEN:         $(echo "$r1" | grep -c 'for key "HTTP.LISTEN"') run(s)"
echo "envy 'invalid socket address syntax' with no name: $(echo "$r1" | grep -c '^   error: invalid socket address syntax$') run(s)"
echo "clap named --http-listen:          $(echo "$r1" | grep -c "for '--http-listen <LISTEN>'") run(s)"
echo "any loader named the missing DB url: $(echo "$r1" | grep -c -i -E 'db[._]url|missing') line(s)"

echo
echo "######## R2: which crates below orders depend on serde directly? cargo tree -e normal -p orders -i serde --depth 1"
( cd shop && cargo +stable tree -q --locked -e normal -p orders -i serde --depth 1 )

echo
echo "######## R3: direct third-party dependencies of the shop workspace, with --no-dedupe"
echo "(the list in out/00-toolchain.txt lacks redis: without --no-dedupe, cargo tree prints the member redisbus"
echo " first as a dependency cut off by --depth 1 and later as a root marked (*) without its own dependencies)"
( cd shop && cargo +stable tree -q --locked --workspace --depth 1 -e normal --prefix none --no-dedupe | grep -v "(" | sort -u )
