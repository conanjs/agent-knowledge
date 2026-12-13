# The cargo-chef README's Dockerfile, adapted to deploy-lab: pinned images, -p/--bin deploy-lab
# instead of --bin app, and distroless cc as the runtime stage instead of debian:trixie-slim.
FROM lukemathwalker/cargo-chef:0.1.78-rust-1.100.1 AS chef
WORKDIR /app

FROM chef AS planner
COPY . .
RUN cargo chef prepare --recipe-path recipe.json

FROM chef AS builder
COPY --from=planner /app/recipe.json recipe.json
RUN cargo chef cook --release -p deploy-lab --recipe-path recipe.json   # dependency layer, cached
COPY . .
RUN cargo build --release -p deploy-lab --bin deploy-lab

FROM gcr.io/distroless/cc-debian13:nonroot AS runtime
COPY --from=builder /app/target/release/deploy-lab /app
ENTRYPOINT ["/app"]
