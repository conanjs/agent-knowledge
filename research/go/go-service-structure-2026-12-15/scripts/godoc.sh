#!/bin/sh
# The standard-library documentation the docs quote, as go1.27.4 prints it
# (offline). pkg.go.dev shows the same text with the "added in" versions.
for sym in \
  net/http.MaxBytesReader net/http.MaxBytesError net/http.Server.Shutdown net/http.Server.RegisterOnShutdown \
  encoding/json.Decoder.DisallowUnknownFields encoding/json/v2.RejectUnknownMembers encoding/json/v2.MatchCaseInsensitiveNames \
  os.LookupEnv os.Getenv errors.Join log/slog.LogValuer testing.T.Setenv testing.T.Parallel \
  context.WithTimeout crypto/rand.Text sync.WaitGroup.Go os/signal.NotifyContext; do
  printf '\n==== go doc %s\n' "$sym"
  go doc "$sym" 2>&1
done
printf '\n==== go doc encoding/json/v2 (package comment, first 40 lines)\n'
go doc encoding/json/v2 | head -40
printf '\n==== api/go1.*.txt: the release that added each symbol\n'
cd "$(go env GOROOT)/api"
grep -H -E 'pkg os, func LookupEnv|pkg errors, func Join|pkg log/slog, type LogValuer interface \{|pkg testing, method \(\*T\) Setenv|pkg net/http, type MaxBytesError struct( |$)|pkg encoding/json, method \(\*Decoder\) DisallowUnknownFields|pkg net/http, method \(\*Server\) Shutdown|pkg net/http, method \(\*Server\) RegisterOnShutdown|pkg crypto/rand, func Text|pkg sync, method \(\*WaitGroup\) Go|pkg os/signal, func NotifyContext|pkg encoding/json/v2, func RejectUnknownMembers|pkg net/http, func MaxBytesReader|pkg context, func WithoutCancel|pkg testing, method \(\*T\) Context' go1*.txt | sort -t: -k2
printf '\n==== go help test: the test result cache\n'
go help test | sed -n '/^In package list mode only, go test caches/,/^unchanged\./p'
