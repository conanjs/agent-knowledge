#!/bin/sh
# Offline step: run inside golang:1.27.4 with --network none (see README.md).
# Writes out/codegen.txt, out/grpc.txt and out/otel.txt.
set -u
export GOMODCACHE=/lab/.cache/gomod GOCACHE=/lab/.cache/gobuild GOBIN=/lab/.cache/bin PATH="/lab/.cache/bin:$PATH" GOPROXY=off
cd /lab
header() {
  echo "# go-ecosystem-2026-12-12: $1"
  echo "# date: $(date -u +%Y-%m-%d); $(go version); image golang:1.27.4; docker run --network none"
  echo "# command: $2"
  echo "# modules: $(go list -m -f '{{.Path}}@{{.Version}}' google.golang.org/grpc google.golang.org/protobuf google.golang.org/genproto/googleapis/rpc go.opentelemetry.io/otel go.opentelemetry.io/otel/sdk go.opentelemetry.io/otel/exporters/stdout/stdouttrace go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp go.opentelemetry.io/contrib/instrumentation/google.golang.org/grpc/otelgrpc | tr '\n' ' ')"
  echo
}
{
  header "code generation with buf and the protoc plugins" "buf lint; buf generate; go vet ./..."
  echo "\$ buf --version; protoc-gen-go --version; protoc-gen-go-grpc --version"
  buf --version; protoc-gen-go --version; protoc-gen-go-grpc --version
  echo; echo "\$ buf lint   (proto/greet/v1/greet.proto, STANDARD rules)"
  buf lint; echo "exit=$?"
  echo; echo "\$ (cd badproto && buf lint)   (unversioned package, Greeter, shared HelloRequest)"
  (cd badproto && buf lint); echo "exit=$?"
  echo; echo "\$ rm -rf gen && buf generate && find gen -type f"
  rm -rf gen && buf generate && find gen -type f | sort
  echo; echo "\$ head -8 of each generated file"
  for f in gen/greet/v1/greet.pb.go gen/greet/v1/greet_grpc.pb.go; do echo "--- $f"; head -8 "$f"; done
  echo; echo "\$ grep exported API in greet_grpc.pb.go"
  grep -E '^(type|func) [A-Z]|SupportPackageIsVersion|mustEmbed|^\s+Get[A-Z]' gen/greet/v1/greet_grpc.pb.go | sed 's/ {$//'
  echo; echo "\$ grep -n 'state  *protoimpl.MessageState\|func (x \*SayHelloRequest) Get' gen/greet/v1/greet.pb.go"
  grep -n 'state  *protoimpl.MessageState\|func (x \*SayHelloRequest) Get' gen/greet/v1/greet.pb.go | head -4
  echo; echo "\$ go vet ./...   (vetcheck/ copies a message by value on purpose)"
  go vet ./... 2>&1; echo "exit=$?"
} > out/codegen.txt 2>&1
{ header "gRPC over bufconn" "go run ./cmd/grpclab"; go run ./cmd/grpclab; echo "exit=$?"; } > out/grpc.txt 2>&1
{ header "OpenTelemetry tracing" "go run ./cmd/otellab"; go run ./cmd/otellab; echo "exit=$?"; } > out/otel.txt 2>&1
echo done
