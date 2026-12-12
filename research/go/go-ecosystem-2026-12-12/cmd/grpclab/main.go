// Command grpclab runs a gRPC server and client over an in-memory bufconn
// listener and prints what each gRPC feature did. Offline; no ports opened.
package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"strings"
	"sync"
	"time"

	"google.golang.org/genproto/googleapis/rpc/errdetails"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/credentials/insecure"
	"google.golang.org/grpc/health"
	healthpb "google.golang.org/grpc/health/grpc_health_v1"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
	"google.golang.org/grpc/test/bufconn"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"

	greetv1 "lab/gen/greet/v1"
)

// order records the sequence in which interceptors and handlers ran.
var (
	orderMu sync.Mutex
	order   []string
)

func record(s string) { orderMu.Lock(); order = append(order, s); orderMu.Unlock() }
func takeOrder() []string {
	orderMu.Lock()
	defer orderMu.Unlock()
	o := order
	order = nil
	return o
}

type server struct {
	greetv1.UnimplementedGreeterServiceServer // embedded by value, as generated code asks
	seen                                      chan string
}

func (s *server) SayHello(ctx context.Context, req *greetv1.SayHelloRequest) (*greetv1.SayHelloResponse, error) {
	record("handler")
	md, _ := metadata.FromIncomingContext(ctx)
	switch req.GetName() {
	case "":
		st := status.New(codes.InvalidArgument, "name is required")
		st, err := st.WithDetails(&errdetails.BadRequest{FieldViolations: []*errdetails.BadRequest_FieldViolation{
			{Field: "name", Description: "must not be empty"},
		}})
		if err != nil {
			return nil, err
		}
		return nil, st.Err()
	case "plain":
		return nil, errors.New("database is down")
	case "wrapped":
		return nil, fmt.Errorf("lookup user: %w", status.Error(codes.NotFound, "no such user"))
	}
	if d := req.GetDelayMs(); d > 0 {
		dl, hasDL := ctx.Deadline()
		left := "none"
		if hasDL {
			left = roundMs(time.Until(dl))
		}
		select {
		case <-time.After(time.Duration(d) * time.Millisecond):
			s.report(fmt.Sprintf("server: finished %dms of work (deadline left at start: %s)", d, left))
		case <-ctx.Done():
			s.report(fmt.Sprintf("server: stopped early, ctx.Err()=%v (deadline left at start: %s)", ctx.Err(), left))
			return nil, ctx.Err()
		}
	}
	_ = grpc.SetHeader(ctx, metadata.Pairs("x-server", "lab"))
	_ = grpc.SetTrailer(ctx, metadata.Pairs("x-elapsed", "1ms"))
	return &greetv1.SayHelloResponse{Message: "hello " + req.GetName() + " (x-request-id=" + strings.Join(md.Get("x-request-id"), ",") + ")"}, nil
}

func (s *server) report(msg string) {
	if s.seen != nil {
		s.seen <- msg
	}
}

func (s *server) CountDown(req *greetv1.CountDownRequest, stream grpc.ServerStreamingServer[greetv1.CountDownResponse]) error {
	for v := req.GetFrom(); v > 0; v-- {
		if err := stream.Send(&greetv1.CountDownResponse{Value: v}); err != nil {
			return err
		}
	}
	return nil
}

func (s *server) Sum(stream grpc.ClientStreamingServer[greetv1.SumRequest, greetv1.SumResponse]) error {
	var total int64
	for {
		req, err := stream.Recv()
		if err == io.EOF {
			return stream.SendAndClose(&greetv1.SumResponse{Total: total})
		}
		if err != nil {
			return err
		}
		total += req.GetValue()
	}
}

func (s *server) Chat(stream grpc.BidiStreamingServer[greetv1.ChatRequest, greetv1.ChatResponse]) error {
	for {
		req, err := stream.Recv()
		if err == io.EOF {
			return nil
		}
		if err != nil {
			return err
		}
		if err := stream.Send(&greetv1.ChatResponse{Text: "echo: " + req.GetText()}); err != nil {
			return err
		}
	}
}

func unaryLog(name string) grpc.UnaryServerInterceptor {
	return func(ctx context.Context, req any, info *grpc.UnaryServerInfo, h grpc.UnaryHandler) (any, error) {
		record(name + " before " + info.FullMethod)
		resp, err := h(ctx, req)
		record(name + " after code=" + status.Code(err).String())
		return resp, err
	}
}

func streamLog(name string) grpc.StreamServerInterceptor {
	return func(srv any, ss grpc.ServerStream, info *grpc.StreamServerInfo, h grpc.StreamHandler) error {
		record(fmt.Sprintf("%s before %s client=%v server=%v", name, info.FullMethod, info.IsClientStream, info.IsServerStream))
		err := h(srv, ss)
		record(name + " after")
		return err
	}
}

func clientRequestID(ctx context.Context, method string, req, reply any, cc *grpc.ClientConn, invoker grpc.UnaryInvoker, opts ...grpc.CallOption) error {
	record("client interceptor " + method)
	ctx = metadata.AppendToOutgoingContext(ctx, "X-Request-ID", "req-42")
	return invoker(ctx, method, req, reply, cc, opts...)
}

type lab struct {
	lis    *bufconn.Listener
	srv    *grpc.Server
	health *health.Server
	impl   *server
}

func startServer() *lab {
	lis := bufconn.Listen(1 << 20)
	srv := grpc.NewServer(
		grpc.ChainUnaryInterceptor(unaryLog("A"), unaryLog("B")),
		grpc.ChainStreamInterceptor(streamLog("S")),
	)
	impl := &server{seen: make(chan string, 4)}
	greetv1.RegisterGreeterServiceServer(srv, impl)
	hs := health.NewServer()
	healthpb.RegisterHealthServer(srv, hs)
	go func() { _ = srv.Serve(lis) }()
	return &lab{lis: lis, srv: srv, health: hs, impl: impl}
}

func (l *lab) dial(target string) (*grpc.ClientConn, error) {
	return grpc.NewClient(target,
		grpc.WithContextDialer(func(ctx context.Context, _ string) (net.Conn, error) { return l.lis.DialContext(ctx) }),
		grpc.WithTransportCredentials(insecure.NewCredentials()),
		grpc.WithChainUnaryInterceptor(clientRequestID),
	)
}

func roundMs(d time.Duration) string {
	return fmt.Sprintf("%dms", d.Round(10*time.Millisecond).Milliseconds())
}

func main() {
	log.SetFlags(0)
	ctx := context.Background()

	fmt.Println("== protobuf messages ==")
	var nilReq *greetv1.SayHelloRequest
	fmt.Printf("nil message getter: GetName()=%q GetDelayMs()=%d (no panic)\n", nilReq.GetName(), nilReq.GetDelayMs())
	a := &greetv1.SayHelloRequest{Name: "ana", DelayMs: 5}
	b := &greetv1.SayHelloRequest{Name: "ana", DelayMs: 5}
	fmt.Printf("a == b: %v; proto.Equal(a, b): %v\n", a == b, proto.Equal(a, b))
	js, _ := protojson.Marshal(a)
	fmt.Printf("protojson: %s\n", strings.ReplaceAll(string(js), " ", ""))
	var fromJSON greetv1.SayHelloRequest
	err := protojson.Unmarshal([]byte(`{"name":"bo","delay_ms":7}`), &fromJSON)
	fmt.Printf("protojson.Unmarshal with proto field name delay_ms: err=%v delayMs=%d\n", err, fromJSON.GetDelayMs())
	wire, _ := proto.Marshal(a)
	fmt.Printf("proto.Marshal: %d bytes\n", len(wire))

	l := startServer()

	fmt.Println("\n== NewClient target schemes over bufconn ==")
	bad, _ := l.dial("bufnet")
	tctx, tcancel := context.WithTimeout(ctx, 2*time.Second)
	_, err = greetv1.NewGreeterServiceClient(bad).SayHello(tctx, &greetv1.SayHelloRequest{Name: "x"})
	tcancel()
	fmt.Printf("target \"bufnet\" (default dns resolver): code=%s\n", status.Code(err))
	_ = bad.Close()
	conn, err := l.dial("passthrough:///bufnet")
	if err != nil {
		log.Fatal(err)
	}
	defer conn.Close()
	client := greetv1.NewGreeterServiceClient(conn)
	takeOrder()

	fmt.Println("\n== unary call, interceptor order, metadata ==")
	var header, trailer metadata.MD
	resp, err := client.SayHello(ctx, &greetv1.SayHelloRequest{Name: "ana"}, grpc.Header(&header), grpc.Trailer(&trailer))
	fmt.Printf("response=%q err=%v\n", resp.GetMessage(), err)
	fmt.Printf("header x-server=%v trailer x-elapsed=%v\n", header.Get("x-server"), trailer.Get("x-elapsed"))
	for i, o := range takeOrder() {
		fmt.Printf("  %d. %s\n", i+1, o)
	}

	fmt.Println("\n== deadline propagation ==")
	dctx, cancel := context.WithTimeout(ctx, 50*time.Millisecond)
	start := time.Now()
	_, err = client.SayHello(dctx, &greetv1.SayHelloRequest{Name: "slow", DelayMs: 200})
	cancel()
	fmt.Printf("client: code=%s after %s\n", status.Code(err), roundMs(time.Since(start)))
	fmt.Println(<-l.impl.seen)
	takeOrder()

	fmt.Println("\n== client cancellation ==")
	cctx, cancel := context.WithCancel(ctx)
	time.AfterFunc(30*time.Millisecond, cancel)
	start = time.Now()
	_, err = client.SayHello(cctx, &greetv1.SayHelloRequest{Name: "slow", DelayMs: 200})
	fmt.Printf("client: code=%s after %s\n", status.Code(err), roundMs(time.Since(start)))
	fmt.Println(<-l.impl.seen)
	takeOrder()

	fmt.Println("\n== errors: status, details, plain and wrapped errors ==")
	_, err = client.SayHello(ctx, &greetv1.SayHelloRequest{Name: ""})
	st := status.Convert(err)
	fmt.Printf("empty name: code=%s message=%q\n", st.Code(), st.Message())
	for _, d := range st.Details() {
		if br, ok := d.(*errdetails.BadRequest); ok {
			for _, v := range br.GetFieldViolations() {
				fmt.Printf("  detail %T: field=%s description=%q\n", d, v.GetField(), v.GetDescription())
			}
		}
	}
	_, err = client.SayHello(ctx, &greetv1.SayHelloRequest{Name: "plain"})
	fmt.Printf("errors.New in handler: code=%s message=%q\n", status.Code(err), status.Convert(err).Message())
	_, err = client.SayHello(ctx, &greetv1.SayHelloRequest{Name: "wrapped"})
	fmt.Printf("fmt.Errorf(%%w) around a status: code=%s message=%q\n", status.Code(err), status.Convert(err).Message())
	_, err = client.Unused(ctx, &greetv1.UnusedRequest{})
	fmt.Printf("method not implemented: code=%s message=%q\n", status.Code(err), status.Convert(err).Message())
	takeOrder()

	fmt.Println("\n== streaming ==")
	cd, _ := client.CountDown(ctx, &greetv1.CountDownRequest{From: 3})
	var got []int32
	for {
		m, err := cd.Recv()
		if err == io.EOF {
			break
		}
		if err != nil {
			log.Fatal(err)
		}
		got = append(got, m.GetValue())
	}
	fmt.Printf("server streaming CountDown(3): %v then io.EOF\n", got)
	sum, _ := client.Sum(ctx)
	for _, v := range []int64{1, 2, 3} {
		_ = sum.Send(&greetv1.SumRequest{Value: v})
	}
	sr, err := sum.CloseAndRecv()
	fmt.Printf("client streaming Sum(1,2,3): total=%d err=%v\n", sr.GetTotal(), err)
	chat, _ := client.Chat(ctx)
	for _, t := range []string{"hi", "bye"} {
		_ = chat.Send(&greetv1.ChatRequest{Text: t})
		r, _ := chat.Recv()
		fmt.Printf("bidi Chat: sent %q got %q\n", t, r.GetText())
	}
	_ = chat.CloseSend()
	_, err = chat.Recv()
	fmt.Printf("bidi Chat after CloseSend: err=%v\n", err)
	time.Sleep(20 * time.Millisecond)
	for _, o := range takeOrder() {
		fmt.Printf("  %s\n", o)
	}

	fmt.Println("\n== health checking ==")
	hc := healthpb.NewHealthClient(conn)
	check := func(svc string) string {
		r, err := hc.Check(ctx, &healthpb.HealthCheckRequest{Service: svc})
		if err != nil {
			return "error code=" + status.Code(err).String()
		}
		return r.GetStatus().String()
	}
	fmt.Printf("initial: \"\"=%s greet.v1.GreeterService=%s\n", check(""), check("greet.v1.GreeterService"))
	l.health.SetServingStatus("greet.v1.GreeterService", healthpb.HealthCheckResponse_SERVING)
	fmt.Printf("after SetServingStatus: greet.v1.GreeterService=%s\n", check("greet.v1.GreeterService"))
	l.health.Shutdown()
	fmt.Printf("after health.Shutdown(): \"\"=%s greet.v1.GreeterService=%s\n", check(""), check("greet.v1.GreeterService"))
	takeOrder()
	l.srv.Stop()

	fmt.Println("\n== GracefulStop versus Stop with a 300ms call in flight ==")
	for _, mode := range []string{"GracefulStop", "Stop"} {
		l := startServer()
		c, _ := l.dial("passthrough:///bufnet")
		cl := greetv1.NewGreeterServiceClient(c)
		done := make(chan error, 1)
		start := time.Now()
		go func() {
			_, err := cl.SayHello(ctx, &greetv1.SayHelloRequest{Name: "slow", DelayMs: 300})
			done <- err
		}()
		time.Sleep(50 * time.Millisecond)
		stopStart := time.Now()
		if mode == "GracefulStop" {
			l.srv.GracefulStop()
		} else {
			l.srv.Stop()
		}
		stopTook := time.Since(stopStart)
		err := <-done
		lctx, lcancel := context.WithTimeout(ctx, time.Second)
		_, errAfter := cl.SayHello(lctx, &greetv1.SayHelloRequest{Name: "late"})
		lcancel()
		fmt.Printf("%s: returned after %s; in-flight call code=%s after %s; new call code=%s\n",
			mode, roundMs(stopTook), status.Code(err), roundMs(time.Since(start)), status.Code(errAfter))
		select {
		case <-l.impl.seen:
		case <-time.After(400 * time.Millisecond):
		}
		_ = c.Close()
		takeOrder()
	}
}
