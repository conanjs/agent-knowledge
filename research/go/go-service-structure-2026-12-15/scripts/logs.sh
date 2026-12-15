#!/bin/sh
# Filter for "go test -v" output: keep what the tests logged and the verdict
# lines, drop the framing and the "file_test.go:NN:" prefix.
grep -vE '^(=== |--- PASS|PASS$)' | sed -E 's/^ +[a-z_0-9]+_test\.go:[0-9]+: //; s/^        //'
