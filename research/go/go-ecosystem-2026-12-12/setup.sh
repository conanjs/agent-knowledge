#!/bin/sh
# Network step (module proxy only): install the pinned code generators and buf,
# generate the Go code, and resolve the pinned modules into go.mod/go.sum.
# Run inside golang:1.27.4 with the lab mounted at /lab (see README.md).
set -eu
export GOMODCACHE=/lab/.cache/gomod GOCACHE=/lab/.cache/gobuild GOBIN=/lab/.cache/bin PATH="/lab/.cache/bin:$PATH"
cd /lab
go install google.golang.org/protobuf/cmd/protoc-gen-go@v1.36.12
go install google.golang.org/grpc/cmd/protoc-gen-go-grpc@v1.6.2
go install github.com/bufbuild/buf/cmd/buf@v1.76.0
buf generate
go get google.golang.org/grpc@v1.86.0 google.golang.org/protobuf@v1.36.12 \
  google.golang.org/genproto/googleapis/rpc@v0.0.0-20261208174415-ec42e8b014cb \
  go.opentelemetry.io/otel@v1.48.0 go.opentelemetry.io/otel/sdk@v1.48.0 \
  go.opentelemetry.io/otel/trace@v1.48.0 \
  go.opentelemetry.io/otel/exporters/stdout/stdouttrace@v1.48.0 \
  go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp@v0.73.0 \
  go.opentelemetry.io/contrib/instrumentation/google.golang.org/grpc/otelgrpc@v0.73.0
go mod tidy
