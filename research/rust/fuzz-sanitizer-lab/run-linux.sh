#!/bin/sh
# Lab steps for the Linux container (rust:1.100.1, linux/amd64), run one at a time:
#   docker exec r1203-b2-t120-lab sh /lab/run-linux.sh <step>
# Every output goes to /lab/out/linux-<step>.txt. Fuzz runs are capped.
set -u
NIGHTLY=nightly-2026-12-02
T=x86_64-unknown-linux-gnu
export CARGO_TERM_COLOR=never
step=$1
# Keep the build off the Windows bind mount; the doc's commands omit this.
TD="--target-dir /work/fuzz-target"
out=/lab/out/linux-$step.txt
run() { echo "\$ $*"; "$@"; echo "exit=$?"; }
tsan_retry() { # $B is the binary, $1 its argument
  for i in $(seq 1 20); do
    $B $1 > /tmp/tsan.out 2>&1; rc=$?
    if ! grep -q "incompatible memory layout" /tmp/tsan.out; then
      echo "\$ $B $1   (started on attempt $i)"; cat /tmp/tsan.out; echo "exit=$rc"; return
    fi
  done
  echo "\$ $B $1: 20 attempts, all FATAL"; cat /tmp/tsan.out
}
container_facts() { # steps 46 to 48: what the container allows
  echo "vm.mmap_rnd_bits=$(cat /proc/sys/vm/mmap_rnd_bits)  personality=$(cat /proc/self/personality)"
  grep -E '^(Seccomp|Seccomp_filters|NoNewPrivs|CapEff|CapBnd):' /proc/self/status
  run setarch x86_64 -R cat /proc/self/personality   # personality(0x0040000), ADDR_NO_RANDOMIZE
  run setarch x86_64 -L true                         # personality(0x0200000), ADDR_COMPAT_LAYOUT
  run setarch x86_64 -R -L true                      # personality(0x0240000)
}
tsan_10() { # $1: TSAN_OPTIONS ("" leaves it unset). 10 starts of the step-46 build, bug then control
  if [ -n "$1" ]; then export TSAN_OPTIONS="$1"; else unset TSAN_OPTIONS; fi
  B=/work/san-tsan/$T/debug/data_race
  for arg in bug ok; do
    a=$arg; [ $a = bug ] && a=""
    for i in 1 2 3 4 5 6 7 8 9 10; do $B $a > /tmp/tsan.$arg.$i 2>&1; echo $? > /tmp/tsan.$arg.$i.rc; done
    echo "=== data_race $a: 10 starts${1:+ (TSAN_OPTIONS=$1)}"
    # The step-43 summary; a leading ==pid== (verbosity=1) is dropped so equal lines group.
    for i in 1 2 3 4 5 6 7 8 9 10; do echo "exit=$(cat /tmp/tsan.$arg.$i.rc) $(sed -E 's/^==[0-9]+==//' /tmp/tsan.$arg.$i | head -c 60 | head -1)"; done | sort | uniq -c
    for i in 1 2 3 4 5 6 7 8 9 10; do f=/tmp/tsan.$arg.$i
      echo "  start $i: exit=$(cat $f.rc) fatal=$(grep -c 'unable to disable ASLR' $f) layout-warning=$(grep -c 'memory layout is incompatible, possibly due to high-entropy ASLR' $f) $(grep -E 'reported [0-9]+ warnings|counter =' $f | tr '\n' ' ')"
    done
  done
  unset TSAN_OPTIONS
}
fuzz_10() { # 10 starts of the step-47 TSan fuzz binary, each with a fresh corpus and a 10,000-input cap
  FB=/work/fuzz-target/$T/release/decode
  for i in 1 2 3 4 5 6 7 8 9 10; do
    C=/work/fz-corpus-$i; A=/work/fz-artifacts-$i/; rm -rf $C $A; mkdir -p $C $A
    $FB -runs=10000 -seed=1 -artifact_prefix=$A $C > /tmp/fz.$i 2>&1; rc=$?
    echo "  start $i: exit=$rc fatal=$(grep -c 'unable to disable ASLR' /tmp/fz.$i) libfuzzer-started=$(grep -c '^INFO: Seed: 1' /tmp/fz.$i) $(grep -oE 'panicked at [^ ]+|Done [0-9]+ runs|Test unit written' /tmp/fz.$i | tr '\n' ' ')"
  done
  echo "--- start 1, full output"; cat /tmp/fz.1
}
{
case $step in
  10-init)
    cd /lab/fuzzlab
    rm -rf fuzz
    run cargo +$NIGHTLY fuzz init -t decode
    run cargo +$NIGHTLY fuzz add header
    run cargo +$NIGHTLY fuzz list
    find fuzz -type f | sort
    echo "--- fuzz/Cargo.toml"; cat fuzz/Cargo.toml
    echo "--- fuzz/fuzz_targets/decode.rs"; cat fuzz/fuzz_targets/decode.rs
    ;;
  15-build)
    # The unit tests, then a verbose build that shows every rustc flag cargo fuzz adds.
    cd /lab/fuzzlab
    echo "\$ cargo +$NIGHTLY test -q   (unit tests, then doctests)"
    cargo +$NIGHTLY test -q 2>&1 | grep "test result"
    touch src/lib.rs fuzz/fuzz_targets/decode.rs   # so a cached build still shows the rustc lines
    run cargo +$NIGHTLY fuzz build -v $TD decode
    ;;
  20-run-decode)
    cd /lab/fuzzlab
    rm -rf fuzz/artifacts/decode fuzz/corpus/decode
    run cargo +$NIGHTLY fuzz run $TD decode -- -max_total_time=60 -seed=1
    ls -l fuzz/artifacts/decode
    ;;
  21-reproduce)
    cd /lab/fuzzlab
    C=$(ls fuzz/artifacts/decode/crash-* | head -1)
    od -c $C
    run cargo +$NIGHTLY fuzz run $TD decode $C
    echo "--- the same with RUST_BACKTRACE=1 and addr2line allowed for the sanitizer stack"
    RUST_BACKTRACE=1 ASAN_OPTIONS=allow_addr2line=1 run cargo +$NIGHTLY fuzz run $TD decode $C
    ;;
  22-tmin)
    cd /lab/fuzzlab
    C=$(ls fuzz/artifacts/decode/crash-* | head -1)
    run cargo +$NIGHTLY fuzz tmin $TD decode $C
    echo "--- a longer hand-made crashing input"
    printf 'name=demo; path=C:\temp; tail=\x4' > /tmp/long-crash
    od -c /tmp/long-crash
    run cargo +$NIGHTLY fuzz tmin $TD decode /tmp/long-crash
    ls -l fuzz/artifacts/decode
    for f in fuzz/artifacts/decode/minimized-*; do echo "$f:"; od -c "$f"; done
    ;;
  23-fixed)
    cd /lab/fuzzlab
    run cargo +$NIGHTLY fuzz run $TD --features fixed decode fuzz/artifacts/decode/*
    run cargo +$NIGHTLY fuzz run $TD --features fixed decode -- -max_total_time=30 -seed=1
    ;;
  30-header-dict)
    # Same seeds and run cap, without and with the dictionary. Each run starts
    # from a fresh corpus copied from fuzz/seeds/header. Full logs: out/linux-30-<mode>-<seed>.log
    cd /lab/fuzzlab
    for seed in 1 2 3; do
      for mode in nodict dict; do
        C=/work/corpus-header-$mode-$seed; rm -rf $C; mkdir -p $C; cp fuzz/seeds/header/* $C/
        A=/work/artifacts-header-$mode-$seed/; rm -rf $A; mkdir -p $A
        D=""; [ $mode = dict ] && D="-dict=fuzz/header.dict"
        L=/lab/out/linux-30-$mode-$seed.log
        echo "=== seed=$seed mode=$mode"
        cargo +$NIGHTLY fuzz run $TD header $C -- -runs=1000000 -seed=$seed -artifact_prefix=$A $D > $L 2>&1
        echo "exit=$?"
        grep -E "Dictionary|INITED|DONE|panicked|overflow|Test unit written|^MS:" $L
        grep -E "^#[0-9]+ +(NEW|REDUCE)" $L | tail -1
        echo "artifacts: $(ls $A)"; for f in $A*; do [ -f "$f" ] && od -c "$f" | head -3; done
        echo "longest prefix of 'checksum' (any case) at a line start in the corpus:"
        for n in 8 7 6 5 4 3 2 1; do p=$(echo checksum | cut -c1-$n); if grep -rlai "^$p" $C >/dev/null 2>&1; then echo "  $p ($n bytes)"; break; fi; done
      done
    done
    ;;
  31-cmin)
    cd /lab/fuzzlab
    echo "before: $(ls fuzz/corpus/decode | wc -l) files, $(cat fuzz/corpus/decode/* | wc -c) bytes"
    run cargo +$NIGHTLY fuzz cmin $TD decode
    echo "after: $(ls fuzz/corpus/decode | wc -l) files, $(cat fuzz/corpus/decode/* | wc -c) bytes"
    ;;
  40-plain)
    # The same programs without any sanitizer, debug and release.
    cd /lab/sanlab
    export CARGO_TARGET_DIR=/work/san-plain
    for b in heap_oob use_after_free data_race; do
      run cargo +$NIGHTLY run -q --bin $b
      run cargo +$NIGHTLY run -q --release --bin $b
    done
    ;;
  41-asan)
    cd /lab/sanlab
    export CARGO_TARGET_DIR=/work/san-asan RUSTFLAGS=-Zsanitizer=address RUSTDOCFLAGS=-Zsanitizer=address
    run cargo +$NIGHTLY build -q -Zbuild-std --target $T --bins
    for b in heap_oob use_after_free; do
      echo "=== $b (bug)"; run cargo +$NIGHTLY run -q -Zbuild-std --target $T --bin $b
      echo "=== $b ok (control)"; run cargo +$NIGHTLY run -q -Zbuild-std --target $T --bin $b ok
    done
    echo "=== heap_oob with ASAN_OPTIONS=allow_addr2line=1 (symbolized through binutils addr2line)"
    ASAN_OPTIONS=allow_addr2line=1 run cargo +$NIGHTLY run -q -Zbuild-std --target $T --bin heap_oob
    ;;
  42-asan-no-build-std)
    cd /lab/sanlab
    export CARGO_TARGET_DIR=/work/san-asan-nostd RUSTFLAGS=-Zsanitizer=address
    echo "=== without -Zbuild-std and without --target"
    run cargo +$NIGHTLY run -q --bin heap_oob
    echo "=== without -Zbuild-std, with --target"
    run cargo +$NIGHTLY run -q --target $T --bin heap_oob
    run cargo +$NIGHTLY run -q --target $T --bin use_after_free
    ;;
  43-tsan)
    # TSan under Docker's default seccomp profile: on a kernel with
    # vm.mmap_rnd_bits=32 most starts die with "incompatible memory layout";
    # tsan_retry reruns a binary until it starts (at most 20 times).
    cd /lab/sanlab
    export CARGO_TARGET_DIR=/work/san-tsan RUSTFLAGS=-Zsanitizer=thread RUSTDOCFLAGS=-Zsanitizer=thread
    echo "vm.mmap_rnd_bits=$(cat /proc/sys/vm/mmap_rnd_bits)"
    run cargo +$NIGHTLY build -q -Zbuild-std --target $T --bins
    B=$CARGO_TARGET_DIR/$T/debug/data_race
    for arg in "" ok; do
      echo "=== data_race $arg: 10 starts"
      for i in 1 2 3 4 5 6 7 8 9 10; do $B $arg > /tmp/tsan.$i 2>&1; echo "exit=$? $(head -c 60 /tmp/tsan.$i | head -1)"; done | sort | uniq -c
    done
    tsan_retry ok
    tsan_retry ""
    ;;
  44-tsan-no-build-std)
    cd /lab/sanlab
    export CARGO_TARGET_DIR=/work/san-tsan-nostd RUSTFLAGS=-Zsanitizer=thread
    run cargo +$NIGHTLY build -q --target $T --bins
    B=$CARGO_TARGET_DIR/$T/debug/data_race
    tsan_retry ok
    tsan_retry ""
    ;;
  45-tsan-aslr)
    # Why most TSan starts fail here: the full FATAL message, and the same
    # personality(ADDR_NO_RANDOMIZE) call made by setarch -R, which Docker's
    # default seccomp profile refuses. Needs the build of step 43.
    echo "vm.mmap_rnd_bits=$(cat /proc/sys/vm/mmap_rnd_bits)"
    B=/work/san-tsan/$T/debug/data_race
    for i in $(seq 1 20); do
      $B ok > /tmp/tsan.out 2>&1; rc=$?
      if grep -q "incompatible memory layout" /tmp/tsan.out; then
        echo "\$ $B ok   (attempt $i)"; cat /tmp/tsan.out; echo "exit=$rc"; break
      fi
    done
    run setarch x86_64 -R true
    ;;
  46-tsan-seccomp)
    # T-179. Run in the container started with
    #   --security-opt seccomp=seccomp/default-plus-addr-no-randomize.json
    # (Docker's default profile plus personality(0x0040000)). The TSan build of
    # step 43, then the same 10 starts, then 10 more with verbosity=1 to show
    # which starts found the layout incompatible (printed only with
    # verbosity=1, before the personality call) and so re-executed without ASLR.
    container_facts
    cd /lab/sanlab
    export CARGO_TARGET_DIR=/work/san-tsan RUSTFLAGS=-Zsanitizer=thread RUSTDOCFLAGS=-Zsanitizer=thread
    run cargo +$NIGHTLY build -q -Zbuild-std --target $T --bins
    tsan_10 ""
    echo "--- data_race (bug), start 1, full output"; cat /tmp/tsan.bug.1
    echo "--- data_race ok, start 1, full output"; cat /tmp/tsan.ok.1
    tsan_10 verbosity=1
    for i in 1 2 3 4 5 6 7 8 9 10; do
      if grep -q 'memory layout is incompatible, possibly' /tmp/tsan.ok.$i; then echo "--- data_race ok, verbosity=1, start $i (layout warning, then re-executed), full output"; cat /tmp/tsan.ok.$i; break; fi
    done
    ;;
  47-fuzz-thread-seccomp)
    # T-179. Same container as step 46: a capped cargo fuzz run under TSan,
    # then 10 direct starts of the fuzz binary (fuzz_10).
    cd /lab/fuzzlab
    C=/work/fz-corpus-run; A=/work/fz-artifacts-run/; rm -rf $C $A; mkdir -p $C $A
    run cargo +$NIGHTLY fuzz run $TD -s thread --build-std decode $C -- -max_total_time=60 -seed=1 -artifact_prefix=$A
    ls -l $A
    fuzz_10
    ;;
  48-tsan-default)
    # T-179 control. Run in a container with Docker's default seccomp profile
    # (no --security-opt), the same image and the same /work volume: the
    # binaries of steps 46 and 47, started the same way.
    container_facts
    tsan_10 ""
    tsan_10 verbosity=1
    for i in 1 2 3 4 5 6 7 8 9 10; do
      if grep -q 'unable to disable ASLR' /tmp/tsan.ok.$i; then echo "--- data_race ok, verbosity=1, start $i (FATAL), full output"; cat /tmp/tsan.ok.$i; break; fi
    done
    echo "=== the TSan fuzz binary of step 47: 10 starts"
    fuzz_10
    ;;
  50-miri)
    cd /lab/sanlab
    export CARGO_TARGET_DIR=/work/san-miri
    run cargo +$NIGHTLY miri --version
    run cargo +$NIGHTLY miri setup
    for b in heap_oob use_after_free data_race; do
      echo "=== $b (bug)"; run cargo +$NIGHTLY miri run -q --bin $b
      echo "=== $b ok (control)"; run cargo +$NIGHTLY miri run -q --bin $b ok
    done
    ;;
  24-run-pairs)
    # An unsafe out-of-bounds read inside a fuzz target: ASan, not a panic, reports it.
    cd /lab/fuzzlab
    rm -rf fuzz/artifacts/pairs fuzz/corpus/pairs
    ASAN_OPTIONS=allow_addr2line=1 run cargo +$NIGHTLY fuzz run $TD pairs -- -max_total_time=60 -seed=1
    ls -l fuzz/artifacts/pairs
    echo "=== same target with --sanitizer none"
    rm -rf fuzz/corpus/pairs
    run cargo +$NIGHTLY fuzz run $TD --sanitizer none pairs -- -runs=200000 -seed=1
    ;;
  25-fuzz-thread)
    # cargo fuzz with -s thread: without and with --build-std (build only).
    cd /lab/fuzzlab
    # Every error block repeats the same help lines; keep the error, note and exit lines.
    run cargo +$NIGHTLY fuzz build $TD -s thread decode 2>&1 | grep -E '^[$]|^error|note:|exit='
    run cargo +$NIGHTLY fuzz build $TD -s thread --build-std decode 2>&1 | grep -E '^[$]|error|Finished|exit=' | head -20
    ;;
  *) echo "unknown step $step"; exit 2 ;;
esac
} 2>&1 | tee $out
