# rustlab/Dockerfile (from knowledge/linux/lab-setup.md step 11)
FROM rust:1.100.0-slim
RUN rustup component add clippy rustfmt \
 && rustup target add thumbv7em-none-eabihf wasm32-unknown-unknown \
 && rustup toolchain install nightly --profile minimal --component miri,rust-src \
 && cargo +nightly miri setup \
 && rm -rf /usr/local/cargo/registry
RUN rustup component add llvm-tools
ENV TZ=UTC
WORKDIR /lab