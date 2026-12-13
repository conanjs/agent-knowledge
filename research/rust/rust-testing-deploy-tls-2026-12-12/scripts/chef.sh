#!/usr/bin/env bash
# cargo-chef multi-stage builds of deploy-lab (docker/chef.Dockerfile -> distroless cc,
# docker/chef-musl.Dockerfile -> scratch): cold build, rebuild after a source-only change, rebuild
# after a dependency change in Cargo.toml; image size, user and a run. Writes out/deploy_chef_<v>.txt.
# CTX: an empty folder outside the repository; the workspace is copied there so edits never touch the lab.
set -u
cd "$(dirname "$0")/.."
export MSYS_NO_PATHCONV=1 CRATES="tokio tokio-rustls rustls rcgen aws-lc-rs aws-lc-sys"
CTX="${CTX:?set CTX to an empty folder outside the repository}"
for v in cc musl; do
  df=docker/chef.Dockerfile; [ $v = musl ] && df=docker/chef-musl.Dockerfile
  mkdir -p "$CTX/$v"; ctx="$CTX/$v"
  cp Cargo.toml Cargo.lock "$ctx/"; for m in deploy-lab testing-lab tls-lab containers-lab; do mkdir -p "$ctx/$m"; cp -r $m/. "$ctx/$m/"; done
  cp $df "$ctx/Dockerfile"
  # A unique value per run in deploy-lab's manifest, so that BuildKit layers cached by an earlier run of
  # this script cannot satisfy steps 2 and 3 (cargo-chef keeps [package.metadata] in recipe.json).
  printf '\n[package.metadata.lab]\nrun = "%s"\n' "$(date +%s)" >> "$ctx/deploy-lab/Cargo.toml"
  scripts/capture.sh deploy_chef_$v.txt bash -c '
    ctx="'"$ctx"'"; v='$v'; TIMEFORMAT="wall time: %Rs"
    steps() { awk '"'"'/^#[0-9]+ \[/ && !/ FROM / {print; p[$1]=1; next} ($1 in p) && / (CACHED|DONE [0-9.]+s)$/ {print; delete p[$1]}'"'"'; }
    echo "Dockerfile: '"$df"'"; for i in $(grep -oE "^FROM [^ ]+" "$ctx/Dockerfile" | cut -d" " -f2 | grep "[:/]" | sort -u); do echo "base $i $(docker image inspect --format "{{index .RepoDigests 0}}" $i)"; done
    echo "== the run value in recipe.json (cargo chef prepare in the cargo-chef image)"
    docker run --rm -v "$(cd "$ctx" && pwd -W):/app:ro" -w /app lukemathwalker/cargo-chef:0.1.78-rust-1.100.1 sh -c "cargo chef prepare --recipe-path /tmp/recipe.json && grep -o \"run = [^n]*\" /tmp/recipe.json | head -1"
    echo "== 1. cold build (--no-cache)"
    time docker build --no-cache --progress=plain -t rlab-chef-$v "$ctx" 2>&1 | steps
    echo "== 2. source-only change (a comment appended to deploy-lab/src/main.rs)"
    echo "// source-only change" >> "$ctx/deploy-lab/src/main.rs"
    time docker build --progress=plain -t rlab-chef-$v "$ctx" 2>&1 | steps
    echo "== 3. dependency change (tokio feature \"time\" added in deploy-lab/Cargo.toml)"
    sed -i "s/features = \[\"rt\", \"net\", \"io-util\", \"macros\"\]/features = [\"rt\", \"net\", \"io-util\", \"macros\", \"time\"]/" "$ctx/deploy-lab/Cargo.toml"; grep "^tokio" "$ctx/deploy-lab/Cargo.toml"
    time docker build --progress=plain -t rlab-chef-$v "$ctx" 2>&1 | steps
    echo "== image"
    docker image inspect --format "size {{.Size}} bytes, user \"{{.Config.User}}\", entrypoint {{.Config.Entrypoint}}" rlab-chef-$v
    docker image ls --format "{{.Repository}}:{{.Tag}} {{.Size}}" rlab-chef-$v
    echo "== run"; docker run --rm rlab-chef-$v; echo "exit=$?"
    echo "== files in the image (docker export | tar -t), first 40"
    c=$(docker create rlab-chef-$v); docker export $c | tar -t | grep -v "/$" | head -40; echo "files: $(docker export $c | tar -t | grep -vc "/$")"
    if [ $v = cc ]; then echo "== /etc/passwd from the image"; docker cp $c:/etc/passwd - | tar -xO; fi
    docker rm $c >/dev/null
  '
done
