// server: grpc.testing.TestService that answers UnaryCall with its pod name (HOSTNAME) as ServerId.
// MAX_CONN_AGE (a Go duration, e.g. 10s) sets keepalive.ServerParameters.MaxConnectionAge.
package main

import (
	"context"
	"log"
	"net"
	"os"
	"time"

	"google.golang.org/grpc"
	"google.golang.org/grpc/keepalive"
	testgrpc "google.golang.org/grpc/interop/grpc_testing"
	testpb "google.golang.org/grpc/interop/grpc_testing"
)

type srv struct {
	testgrpc.UnimplementedTestServiceServer
	name string
}

func (s *srv) UnaryCall(context.Context, *testpb.SimpleRequest) (*testpb.SimpleResponse, error) {
	return &testpb.SimpleResponse{ServerId: s.name}, nil
}

func main() {
	name, _ := os.Hostname()
	var opts []grpc.ServerOption
	if v := os.Getenv("MAX_CONN_AGE"); v != "" {
		d, err := time.ParseDuration(v)
		if err != nil {
			log.Fatal(err)
		}
		opts = append(opts, grpc.KeepaliveParams(keepalive.ServerParameters{MaxConnectionAge: d, MaxConnectionAgeGrace: 5 * time.Second}))
	}
	lis, err := net.Listen("tcp", ":50051")
	if err != nil {
		log.Fatal(err)
	}
	gs := grpc.NewServer(opts...)
	testgrpc.RegisterTestServiceServer(gs, &srv{name: name})
	log.Printf("server %s listening on :50051 MAX_CONN_AGE=%q", name, os.Getenv("MAX_CONN_AGE"))
	log.Fatal(gs.Serve(lis))
}
