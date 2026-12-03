#!/bin/sh
# Runs inside a golang:1.27.4 container that has staticcheck 2026.2.2 and apidiff on PATH
# (see README.md). The lab folder is mounted read-only at /lab; work happens in a copy.
# No network is needed: every module is local (replace directives or go.work).
set -u
rm -rf /tmp/work && cp -r /lab /tmp/work && cd /tmp/work || exit 1
export GOFLAGS=-mod=mod GOPROXY=off GOTOOLCHAIN=local GOWORK=off

echo "== versions"
go version
staticcheck -version
go version -m "$(command -v apidiff)" | sed -n '2,3p'

echo
echo "== SA1019, one module: package lib and package lib/internalcaller"
(cd deprecation/lib && staticcheck ./...; echo "exit=$?")

echo
echo "== SA1019, second module through a replace directive: importer"
(cd deprecation/importer && staticcheck ./...; echo "exit=$?")

echo
echo "== SA1019, both modules in one go.work: importer"
(cd deprecation && export GOFLAGS= GOWORK=/tmp/work/deprecation/go.work && go work init ./lib ./importer && cd importer && staticcheck ./...; echo "exit=$?")

echo
echo "== go vet, second module through a replace directive: importer (vet has no deprecation check)"
(cd deprecation/importer && go vet ./...; echo "exit=$?")

cases="ifacemethod addparam variadic removefunc structfield nocompare addmethod deprecated"
echo
echo "== apidiff: old export data written from apidiff/old, compared with apidiff/new"
for c in $cases; do
  (cd apidiff/old && apidiff -w "/tmp/$c.export" "example.com/api/$c") || echo "write failed: $c"
done
for c in $cases; do
  echo "-- $c (all changes)"
  (cd apidiff/new && apidiff "/tmp/$c.export" "example.com/api/$c"; echo "exit=$?")
  echo "-- $c (-incompatible)"
  (cd apidiff/new && apidiff -incompatible "/tmp/$c.export" "example.com/api/$c"; echo "exit=$?")
done

echo
echo "== compile check: a client module built against apidiff/old, then apidiff/new"
for side in old new; do
  (cd apidiff/client && go mod edit -replace "example.com/api=../$side")
  for c in $cases; do
    echo "-- $side $c"
    (cd apidiff/client && go build "./$c" 2>&1; echo "exit=$?")
  done
done

echo
echo "== SA1019 in the client module against apidiff/new (the deprecated case)"
(cd apidiff/client && staticcheck ./deprecated ./addmethod; echo "exit=$?")
