#!/usr/bin/env bash
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
# Git Bash or MSYS2 on Windows: docker and curl are Windows programs. Give them Windows paths (cygpath -m prints
# D:/x/y) and turn off MSYS's argument conversion, which would rewrite "$here:/src:ro" as a list of paths.
if command -v cygpath >/dev/null 2>&1; then
  export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'
  hostpath() { cygpath -m "$1"; }
else
  hostpath() { printf '%s\n' "$1"; }
fi
deps=$(mktemp -d)
trap 'rm -f "$deps/core.jar" "$deps/processor.jar" "$deps/cli.jar" "$deps/math.jar"; rmdir "$deps"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
base=https://repo.maven.apache.org/maven2
fetch() { curl -fsSL --connect-timeout 8 --max-time 60 "$base/$2.jar" -o "$(hostpath "$deps")/$1.jar"; }
fetch core org/openjdk/jmh/jmh-core/1.37/jmh-core-1.37
fetch processor org/openjdk/jmh/jmh-generator-annprocess/1.37/jmh-generator-annprocess-1.37
fetch cli net/sf/jopt-simple/jopt-simple/5.0.4/jopt-simple-5.0.4
fetch math org/apache/commons/commons-math3/3.6.1/commons-math3-3.6.1
docker run --rm --cpus=2 --memory=1g --network none -v "$(hostpath "$here"):/src:ro" -v "$(hostpath "$deps"):/deps:ro" \
  eclipse-temurin:21-jdk@sha256:8ad118b146aa92da815b576441acd6b42b38236797ad0b6edc8c200b85bb0734 sh -ec '
  cd /deps
  printf "%s\n" \
    "dc0eaf2bbf0036a70b60798c785d6e03a9daf06b68b8edb0f1ba9eb3421baeb3  core.jar" \
    "6a5604b5b804e0daca1145df1077609321687734a8b49387e49f10557c186c77  processor.jar" \
    "df26cc58f235f477db07f753ba5a3ab243ebe5789d9f89ecf68dd62ea9a66c28  cli.jar" \
    "1e56d7b058d28b65abd256b8458e3885b674c1d588fa43cd7d1cbb9c7ef2b308  math.jar" | sha256sum -c -
  cd /tmp
  mkdir classes
  javac --release 21 -cp "/deps/*" -processorpath /deps/core.jar:/deps/processor.jar \
      -processor org.openjdk.jmh.generators.BenchmarkProcessor -d classes /src/LookupBench.java
  java -cp "/tmp/classes:/deps/*" org.openjdk.jmh.Main "lab.LookupBench.*" -t 1 -foe true "$@"
' sh "$@"
