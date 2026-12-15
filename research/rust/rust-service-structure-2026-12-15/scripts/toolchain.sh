#!/usr/bin/env bash
# Records the toolchains, containers and crate versions the lab used
# (no installs: RUSTUP_AUTO_INSTALL=0).
set -u
export RUSTUP_AUTO_INSTALL=0 MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/.."
echo "== rustup --version"; rustup --version 2>&1
echo "== rustup toolchain list"; rustup toolchain list
echo "== components of stable (1.100.1)"; rustup component list --installed --toolchain stable
echo "== components of 1.100.0"; rustup component list --installed --toolchain 1.100.0
echo "== rustfmt +1.100.0 --version"; rustfmt +1.100.0 --version
echo "== docker"; docker version --format 'client {{.Client.Version}}, server {{.Server.Version}}'
echo "== images used (tag, digest)"
docker image inspect postgres:17 redis:8 apache/kafka:4.4.0 rabbitmq:4.4.2 --format '{{index .RepoTags 0}}  {{index .RepoDigests 0}}'
echo "== servers"
echo "PostgreSQL $(docker exec rsvc-postgres psql -U postgres -At -c 'show server_version')"
echo "$(docker exec rsvc-redis redis-server --version)"
echo "Kafka $(docker exec rsvc-kafka sh -c '/opt/kafka/bin/kafka-topics.sh --version' 2>/dev/null)"
echo "RabbitMQ $(docker exec rsvc-rabbitmq rabbitmqctl version 2>/dev/null)"
echo "== node, git, curl"; node --version; git --version; curl --version | head -1
echo "== direct third-party dependencies of the shop workspace (cargo tree --depth 1 --no-dedupe, then sort -u)"
# --no-dedupe was added in review: without it a member first seen as a cut-off dependency is later
# printed as a root marked (*) without its own dependencies, which hid redis in out/00-toolchain.txt.
( cd shop && cargo +stable tree -q --workspace --depth 1 -e normal --prefix none --no-dedupe | grep -v "(" | sort -u )
echo "== packages in shop/Cargo.lock: $(grep -c '^name = ' shop/Cargo.lock); in configlab/Cargo.lock: $(grep -c '^name = ' configlab/Cargo.lock)"
echo "== formatting and lints (toolchain 1.100.0, the only installed one with rustfmt and Clippy)"
for d in shop configlab layouts/by-layer layouts/by-domain; do ( cd $d && cargo +1.100.0 fmt --all --check >/dev/null 2>&1; echo "cargo +1.100.0 fmt --all --check in $d: exit $?" ); done
( cd shop && cargo +1.100.0 clippy -q --workspace --all-targets 2>&1 | grep -c "^warning" | sed 's/^/cargo +1.100.0 clippy --workspace --all-targets in shop: warnings: /' )
