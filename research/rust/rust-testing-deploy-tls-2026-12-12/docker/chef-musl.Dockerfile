# The same layering for a static musl binary: cargo-chef installed from crates.io in the official
# Alpine Rust image (as the README's musl example does with `cargo install`), runtime FROM scratch.
# Alpine's host target is x86_64-unknown-linux-musl, so no --target is needed here.
FROM rust:1.100.1-alpine AS chef
RUN cargo install --locked cargo-chef --version 0.1.78
WORKDIR /app

FROM chef AS planner
COPY . .
RUN cargo chef prepare --recipe-path recipe.json

FROM chef AS builder
COPY --from=planner /app/recipe.json recipe.json
RUN cargo chef cook --release -p deploy-lab --recipe-path recipe.json
COPY . .
RUN cargo build --release -p deploy-lab --bin deploy-lab

FROM scratch AS runtime
COPY --from=builder /app/target/release/deploy-lab /app
ENTRYPOINT ["/app"]
