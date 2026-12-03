#!/bin/sh
# Verifier probe 2: goimports -l as a CI gate (exit codes), golang:1.27.4 linux/amd64, 2026-12-02.
set -u
W=/work/verifylab/w2
rm -rf "$W" && mkdir -p "$W" && cd "$W"
export PATH="$PATH:$(go env GOPATH)/bin"
go install golang.org/x/tools/cmd/goimports@v0.53.0 2>&1 | tail -1
mkdir -p m/internal/greet/words
printf 'module lab.example/fmtlab\n\ngo 1.27.4\n' > m/go.mod
printf 'package words\n\n// Hi greets.\nconst Hi = "hi"\n' > m/internal/greet/words/words.go
printf 'package greet\n\nimport (\n\t"fmt"\n\t"lab.example/fmtlab/internal/greet/words"\n\t"strings"\n)\n\n// G greets.\nfunc G() string { return fmt.Sprint(words.Hi, strings.ToUpper("x")) }\n' > m/internal/greet/greet.go
cd m
echo "== unformatted imports"
goimports -local lab.example/fmtlab -l .; echo "goimports -l exit=$?"
test -z "$(goimports -local lab.example/fmtlab -l .)"; echo "test -z gate exit=$?"
out=$(goimports -local lab.example/fmtlab -l . 2>&1) && test -z "$out"; echo "out= gate exit=$?"
echo "== syntax error file"
goimports -local lab.example/fmtlab -w internal/greet/greet.go
printf 'package greet\n\nfunc Bad( {\n' > internal/greet/bad.go
goimports -local lab.example/fmtlab -l .; echo "goimports -l exit=$?"
test -z "$(goimports -local lab.example/fmtlab -l . 2>/dev/null)"; echo "test -z gate exit=$?"
out=$(goimports -local lab.example/fmtlab -l . 2>&1) && test -z "$out"; echo "out= gate exit=$?"
echo "== clean tree"
rm internal/greet/bad.go
out=$(goimports -local lab.example/fmtlab -l . 2>&1) && test -z "$out"; echo "out= gate exit=$?"
echo "== done"
