#!/bin/sh
set -u
mkdir -p out
{
  echo "=== ENV ==="
  go version
  go env GOOS GOARCH GOHOSTOS GOHOSTARCH CGO_ENABLED
  echo "cross linux/arm64 CGO_ENABLED=$(GOOS=linux GOARCH=arm64 go env CGO_ENABLED)"
  echo "dist list count=$(go tool dist list | wc -l)"

  echo ""
  echo "=== MAIN LAB ==="
  go run .

  echo ""
  echo "=== GOFMT DOC COMMENTS ==="
  gofmt -d doclab/doclab.go

  echo ""
  echo "=== GO DOC ==="
  go doc -short ./doclab
  echo "--- with -u ---"
  go doc -u ./doclab

  echo ""
  echo "=== GO TEST DOCLAB ==="
  go test -v ./doclab

  echo ""
  echo "=== GO GENERATE ==="
  go generate -x ./genlab

  echo ""
  echo "=== BUILDMODE PIE ==="
  go build -buildmode=pie -o /tmp/golab-pie .
  echo "pie exit=$?"
  ls -lh /tmp/golab-pie
} 2>&1 | tee out/run.txt
