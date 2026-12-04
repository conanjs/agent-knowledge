// T-134 lab: deadlines, cancellation, retries and status codes in grpc-go.
//
// One binary, two roles:
//
//	lab server -name back  -addr 127.0.0.1:50051
//	lab server -name front -addr 127.0.0.1:50052 -next 127.0.0.1:50051
//	lab client -target 127.0.0.1:50052 -mode <mode> [-timeout 2s] [-cancel-after 500ms] [-sc file.json] [-wfr]
//
// The service is grpc.testing.TestService from the grpc-go module (no protoc step).
// The client picks the server behaviour with the "x-mode" request header.
package main

import (
	"context"
	"flag"
	"fmt"
	"log"
	"net"
	"os"
	"strconv"
	"sync"
	"time"

	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/credentials/insecure"
	testgrpc "google.golang.org/grpc/interop/grpc_testing"
	testpb "google.golang.org/grpc/interop/grpc_testing"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
)

type server struct {
	testgrpc.UnimplementedTestServiceServer
	name string
	next testgrpc.TestServiceClient // set on the front server only
	mu   sync.Mutex
	seen map[string]int // attempts per x-id, for the "fail-twice" mode
}

func first(md metadata.MD, k string) string {
	if v := md.Get(k); len(v) > 0 {
		return v[0]
	}
	return "-"
}

func (s *server) UnaryCall(ctx context.Context, req *testpb.SimpleRequest) (*testpb.SimpleResponse, error) {
	md, _ := metadata.FromIncomingContext(ctx)
	mode := first(md, "x-mode")
	remaining := "none"
	if dl, ok := ctx.Deadline(); ok {
		remaining = time.Until(dl).Round(10 * time.Millisecond).String()
	}
	log.Printf("[%s] recv mode=%s grpc-previous-rpc-attempts=%s deadline-remaining=%s",
		s.name, mode, first(md, "grpc-previous-rpc-attempts"), remaining)
	ok := &testpb.SimpleResponse{ServerId: s.name}

	switch mode {
	case "ok":
		return ok, nil
	case "slow": // work for 5 s in 100 ms steps, checking for cancellation between steps
		start := time.Now()
		for i := 0; i < 50; i++ {
			select {
			case <-ctx.Done():
				log.Printf("[%s] stopped work after %s: ctx.Err()=%v", s.name, time.Since(start).Round(100*time.Millisecond), ctx.Err())
				return nil, status.FromContextError(ctx.Err()).Err()
			case <-time.After(100 * time.Millisecond):
			}
		}
		log.Printf("[%s] finished 5 s of work", s.name)
		return ok, nil
	case "chain": // front: spend 500 ms, then call back with the same ctx (deadline and cancellation propagate)
		time.Sleep(500 * time.Millisecond)
		out := metadata.AppendToOutgoingContext(ctx, "x-mode", "slow")
		_, err := s.next.UnaryCall(out, &testpb.SimpleRequest{})
		log.Printf("[%s] downstream call ended: code=%s; own ctx.Err()=%v", s.name, status.Code(err), ctx.Err())
		if err != nil {
			return nil, err
		}
		return ok, nil
	case "fail-unavailable":
		return nil, status.Error(codes.Unavailable, "simulated outage")
	case "fail-invalid":
		return nil, status.Error(codes.InvalidArgument, "bad input")
	case "fail-internal":
		return nil, status.Error(codes.Internal, "bug")
	case "fail-twice": // UNAVAILABLE on attempts 1 and 2 for the same x-id, then OK
		id := first(md, "x-id")
		s.mu.Lock()
		s.seen[id]++
		n := s.seen[id]
		s.mu.Unlock()
		if n <= 2 {
			return nil, status.Errorf(codes.Unavailable, "attempt %d fails", n)
		}
		return ok, nil
	case "header-then-unavailable": // headers sent first: the RPC is committed, so no retry
		if err := grpc.SendHeader(ctx, metadata.Pairs("x-sent", "yes")); err != nil {
			return nil, err
		}
		return nil, status.Error(codes.Unavailable, "failed after headers")
	}
	return nil, status.Errorf(codes.Unimplemented, "unknown mode %q", mode)
}

func runServer(name, addr, next string) {
	lis, err := net.Listen("tcp", addr)
	if err != nil {
		log.Fatal(err)
	}
	s := &server{name: name, seen: map[string]int{}}
	if next != "" {
		cc, err := grpc.NewClient(next, grpc.WithTransportCredentials(insecure.NewCredentials()))
		if err != nil {
			log.Fatal(err)
		}
		s.next = testgrpc.NewTestServiceClient(cc)
	}
	gs := grpc.NewServer()
	testgrpc.RegisterTestServiceServer(gs, s)
	log.Printf("[%s] listening on %s", name, addr)
	log.Fatal(gs.Serve(lis))
}

func runClient(target, mode string, timeout, cancelAfter time.Duration, scFile string, wfr bool, id string) {
	opts := []grpc.DialOption{grpc.WithTransportCredentials(insecure.NewCredentials())}
	if scFile != "" {
		sc, err := os.ReadFile(scFile)
		if err != nil {
			log.Fatal(err)
		}
		opts = append(opts, grpc.WithDefaultServiceConfig(string(sc)))
	}
	cc, err := grpc.NewClient(target, opts...)
	if err != nil {
		log.Fatal(err)
	}
	defer cc.Close()
	ctx := context.Background()
	var cancel context.CancelFunc = func() {}
	if timeout > 0 {
		ctx, cancel = context.WithTimeout(ctx, timeout)
	} else if cancelAfter > 0 {
		ctx, cancel = context.WithCancel(ctx)
		time.AfterFunc(cancelAfter, func() { log.Printf("[client] calling cancel() after %s", cancelAfter); cancel() })
	}
	defer cancel()
	ctx = metadata.AppendToOutgoingContext(ctx, "x-mode", mode, "x-id", id)
	var callOpts []grpc.CallOption
	if wfr {
		callOpts = append(callOpts, grpc.WaitForReady(true))
	}
	var hdr metadata.MD
	callOpts = append(callOpts, grpc.Header(&hdr))
	start := time.Now()
	resp, err := testgrpc.NewTestServiceClient(cc).UnaryCall(ctx, &testpb.SimpleRequest{}, callOpts...)
	el := time.Since(start).Round(100 * time.Millisecond)
	if err != nil {
		st, _ := status.FromError(err)
		log.Printf("[client] mode=%s result code=%s (%d) msg=%q elapsed~%s ctx.Err()=%v", mode, st.Code(), st.Code(), st.Message(), el, ctx.Err())
		return
	}
	log.Printf("[client] mode=%s result code=OK served-by=%s elapsed~%s", mode, resp.GetServerId(), el)
}

func main() {
	log.SetFlags(log.Ltime | log.Lmicroseconds)
	if len(os.Args) < 2 {
		fmt.Fprintln(os.Stderr, "usage: lab server|client ...")
		os.Exit(2)
	}
	fs := flag.NewFlagSet(os.Args[1], flag.ExitOnError)
	name := fs.String("name", "server", "server name")
	addr := fs.String("addr", "127.0.0.1:50051", "listen address")
	next := fs.String("next", "", "downstream server address")
	target := fs.String("target", "127.0.0.1:50052", "client target")
	mode := fs.String("mode", "ok", "server behaviour")
	timeout := fs.Duration("timeout", 0, "client deadline (0 = none)")
	cancelAfter := fs.Duration("cancel-after", 0, "cancel the call after this long")
	sc := fs.String("sc", "", "service config JSON file")
	wfr := fs.Bool("wfr", false, "wait for ready")
	id := fs.String("id", strconv.FormatInt(time.Now().UnixNano(), 10), "request id")
	fs.Parse(os.Args[2:])
	switch os.Args[1] {
	case "server":
		runServer(*name, *addr, *next)
	case "client":
		runClient(*target, *mode, *timeout, *cancelAfter, *sc, *wfr, *id)
	}
}
