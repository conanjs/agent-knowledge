// Command otellab shows OpenTelemetry tracing in Go: SDK setup, W3C
// traceparent propagation over otelhttp and otelgrpc hops, slog records
// carrying trace_id/span_id, the span API, sampling, limits and flushing.
// Spans go to in-memory recorders or the stdout exporter; no collector.
package main

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"log"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"sort"
	"strings"
	"sync/atomic"

	"go.opentelemetry.io/contrib/instrumentation/google.golang.org/grpc/otelgrpc"
	"go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/codes"
	"go.opentelemetry.io/otel/exporters/stdout/stdouttrace"
	"go.opentelemetry.io/otel/propagation"
	"go.opentelemetry.io/otel/sdk/resource"
	sdktrace "go.opentelemetry.io/otel/sdk/trace"
	"go.opentelemetry.io/otel/sdk/trace/tracetest"
	"go.opentelemetry.io/otel/trace"
	"google.golang.org/grpc"
	grpccodes "google.golang.org/grpc/codes"
	"google.golang.org/grpc/credentials/insecure"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
	"google.golang.org/grpc/test/bufconn"

	greetv1 "lab/gen/greet/v1"
)

// countingExporter counts exported spans and never forgets them.
type countingExporter struct {
	n    atomic.Int64
	shut atomic.Bool
}

func (e *countingExporter) ExportSpans(_ context.Context, spans []sdktrace.ReadOnlySpan) error {
	e.n.Add(int64(len(spans)))
	return nil
}
func (e *countingExporter) Shutdown(context.Context) error { e.shut.Store(true); return nil }

// traceHandler adds trace_id and span_id to every record logged with a
// context that carries a valid span.
type traceHandler struct{ slog.Handler }

func (h traceHandler) Handle(ctx context.Context, r slog.Record) error {
	if sc := trace.SpanContextFromContext(ctx); sc.IsValid() {
		r.AddAttrs(slog.String("trace_id", sc.TraceID().String()), slog.String("span_id", sc.SpanID().String()))
	}
	return h.Handler.Handle(ctx, r)
}
func (h traceHandler) WithAttrs(a []slog.Attr) slog.Handler { return traceHandler{h.Handler.WithAttrs(a)} }
func (h traceHandler) WithGroup(n string) slog.Handler      { return traceHandler{h.Handler.WithGroup(n)} }

var logger = slog.New(traceHandler{slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
	ReplaceAttr: func(_ []string, a slog.Attr) slog.Attr {
		if a.Key == slog.TimeKey {
			return slog.Attr{}
		}
		return a
	},
})})

func newTP(opts ...sdktrace.TracerProviderOption) (*sdktrace.TracerProvider, *tracetest.SpanRecorder) {
	sr := tracetest.NewSpanRecorder()
	res, err := resource.Merge(resource.Default(), resource.NewSchemaless(attribute.String("service.name", "otellab")))
	if err != nil {
		log.Fatal(err)
	}
	opts = append([]sdktrace.TracerProviderOption{sdktrace.WithSpanProcessor(sr), sdktrace.WithResource(res)}, opts...)
	return sdktrace.NewTracerProvider(opts...), sr
}

func short(id fmt.Stringer) string { return id.String()[:8] }

func dump(sr *tracetest.SpanRecorder, attrKeys ...string) {
	spans := sr.Ended()
	sort.SliceStable(spans, func(i, j int) bool { return spans[i].StartTime().Before(spans[j].StartTime()) })
	for _, s := range spans {
		parent := "-"
		if s.Parent().IsValid() {
			parent = short(s.Parent().SpanID())
			if s.Parent().IsRemote() {
				parent += "(remote)"
			}
		}
		var attrs []string
		for _, kv := range s.Attributes() {
			for _, k := range attrKeys {
				if string(kv.Key) == k {
					attrs = append(attrs, fmt.Sprintf("%s=%s", kv.Key, kv.Value.Emit()))
				}
			}
		}
		fmt.Printf("  span %-34q kind=%-8s trace=%s… span=%s… parent=%s status=%s %s\n",
			s.Name(), s.SpanKind(), short(s.SpanContext().TraceID()), short(s.SpanContext().SpanID()), parent,
			s.Status().Code, strings.Join(attrs, " "))
		if s.SpanKind() == trace.SpanKindServer || s.SpanKind() == trace.SpanKindClient {
			var keys []string
			for _, kv := range s.Attributes() {
				keys = append(keys, string(kv.Key))
			}
			sort.Strings(keys)
			fmt.Printf("       attribute keys: %s\n", strings.Join(keys, " "))
		}
	}
}

func httpHop(title string, tp trace.TracerProvider, sr *tracetest.SpanRecorder, handlerOpts ...otelhttp.Option) {
	fmt.Println("\n== " + title + " ==")
	mux := http.NewServeMux()
	mux.HandleFunc("GET /users/{id}", func(w http.ResponseWriter, r *http.Request) {
		fmt.Printf("  server: traceparent header=%q r.Pattern=%q\n", r.Header.Get("traceparent"), r.Pattern)
		logger.InfoContext(r.Context(), "loading user", "id", r.PathValue("id"))
		logger.Info("log call without the request context")
		if strings.Contains(title, "SetName") {
			span := trace.SpanFromContext(r.Context())
			span.SetName(r.Method + " " + r.Pattern)
			span.SetAttributes(attribute.String("http.route", r.Pattern))
		}
		_, _ = io.WriteString(w, "ok")
	})
	opts := append([]otelhttp.Option{otelhttp.WithTracerProvider(tp)}, handlerOpts...)
	srv := httptest.NewServer(otelhttp.NewHandler(mux, "server", opts...))
	defer srv.Close()
	client := &http.Client{Transport: otelhttp.NewTransport(http.DefaultTransport, otelhttp.WithTracerProvider(tp))}

	ctx, parent := tp.Tracer("otellab").Start(context.Background(), "checkout")
	req, _ := http.NewRequestWithContext(ctx, http.MethodGet, srv.URL+"/users/42", nil)
	resp, err := client.Do(req)
	if err != nil {
		log.Fatal(err)
	}
	_, _ = io.Copy(io.Discard, resp.Body)
	_ = resp.Body.Close()
	parent.End()
	dump(sr, "http.request.method", "http.response.status_code", "http.route", "url.path")
}

type greeter struct {
	greetv1.UnimplementedGreeterServiceServer
}

func (greeter) SayHello(ctx context.Context, req *greetv1.SayHelloRequest) (*greetv1.SayHelloResponse, error) {
	md, _ := metadata.FromIncomingContext(ctx)
	fmt.Printf("  server: incoming metadata traceparent=%v\n", md.Get("traceparent"))
	logger.InfoContext(ctx, "greeting", "name", req.GetName())
	if req.GetName() == "missing" {
		return nil, status.Error(grpccodes.NotFound, "no such user")
	}
	return &greetv1.SayHelloResponse{Message: "hello " + req.GetName()}, nil
}

func grpcHop(tp trace.TracerProvider, sr *tracetest.SpanRecorder) {
	fmt.Println("\n== otelgrpc hop (stats handlers) over bufconn ==")
	lis := bufconn.Listen(1 << 20)
	srv := grpc.NewServer(grpc.StatsHandler(otelgrpc.NewServerHandler(otelgrpc.WithTracerProvider(tp))))
	greetv1.RegisterGreeterServiceServer(srv, greeter{})
	go func() { _ = srv.Serve(lis) }()
	defer srv.Stop()
	conn, err := grpc.NewClient("passthrough:///bufnet",
		grpc.WithContextDialer(func(ctx context.Context, _ string) (net.Conn, error) { return lis.DialContext(ctx) }),
		grpc.WithTransportCredentials(insecure.NewCredentials()),
		grpc.WithStatsHandler(otelgrpc.NewClientHandler(otelgrpc.WithTracerProvider(tp))),
	)
	if err != nil {
		log.Fatal(err)
	}
	defer conn.Close()
	client := greetv1.NewGreeterServiceClient(conn)
	ctx, parent := tp.Tracer("otellab").Start(context.Background(), "checkout")
	_, err = client.SayHello(ctx, &greetv1.SayHelloRequest{Name: "ana"})
	fmt.Printf("  client: ok call err=%v\n", err)
	_, err = client.SayHello(ctx, &greetv1.SayHelloRequest{Name: "missing"})
	fmt.Printf("  client: NotFound call code=%s\n", status.Code(err))
	parent.End()
	dump(sr, "rpc.system", "rpc.system.name", "rpc.method", "rpc.service", "rpc.grpc.status_code", "rpc.response.status_code", "rpc.status_code")
}

func main() {
	log.SetFlags(0)
	ctx := context.Background()

	fmt.Println("== SDK defaults ==")
	fmt.Printf("global propagator before SetTextMapPropagator: fields=%v\n", otel.GetTextMapPropagator().Fields())
	_, noop := otel.Tracer("x").Start(ctx, "before SetTracerProvider")
	fmt.Printf("global tracer before SetTracerProvider: recording=%v valid=%v\n", noop.IsRecording(), noop.SpanContext().IsValid())
	tp0, _ := newTP()
	_, s0 := tp0.Tracer("otellab").Start(ctx, "root")
	fmt.Printf("NewTracerProvider default sampler: root sampled=%v\n", s0.SpanContext().IsSampled())
	s0.End()
	res, _ := resource.Merge(resource.Default(), resource.NewSchemaless(attribute.String("service.name", "otellab")))
	sn, _ := res.Set().Value("service.name")
	fmt.Printf("resource service.name=%s schemaURL=%s\n", sn.Emit(), res.SchemaURL())
	_, err := resource.Merge(resource.Default(), resource.NewWithAttributes("https://opentelemetry.io/schemas/1.4.0", attribute.String("service.name", "otellab")))
	fmt.Printf("Merge with a different schema URL: errors.Is(err, ErrSchemaURLConflict)=%v\n", errors.Is(err, resource.ErrSchemaURLConflict))

	tp, sr := newTP()
	httpHop("otelhttp hop with the default (no-op) global propagator", tp, sr)

	otel.SetTextMapPropagator(propagation.NewCompositeTextMapPropagator(propagation.TraceContext{}, propagation.Baggage{}))
	fmt.Printf("\nglobal propagator after SetTextMapPropagator: fields=%v\n", otel.GetTextMapPropagator().Fields())
	tp, sr = newTP()
	httpHop("otelhttp hop with TraceContext propagator", tp, sr)

	tp, sr = newTP()
	httpHop("otelhttp hop with WithSpanNameFormatter using r.Pattern", tp, sr,
		otelhttp.WithSpanNameFormatter(func(_ string, r *http.Request) string { return r.Method + " " + r.Pattern }))

	tp, sr = newTP()
	httpHop("otelhttp hop with span.SetName and http.route set inside the handler", tp, sr)

	tp, sr = newTP()
	grpcHop(tp, sr)

	fmt.Println("\n== span API: status, events, RecordError ==")
	tp, sr = newTP()
	tr := tp.Tracer("otellab")
	_, s := tr.Start(ctx, "record-error-only")
	s.RecordError(errors.New("disk full"))
	s.End()
	_, s = tr.Start(ctx, "record-error-and-set-status")
	s.RecordError(errors.New("disk full"))
	s.SetStatus(codes.Error, "disk full")
	s.End()
	_, s = tr.Start(ctx, "ok-then-error")
	s.SetStatus(codes.Ok, "")
	s.SetStatus(codes.Error, "late failure")
	s.End()
	_, s = tr.Start(ctx, "event")
	s.AddEvent("cache miss", trace.WithAttributes(attribute.String("key", "user:42")))
	s.End()
	for _, sp := range sr.Ended() {
		var ev []string
		for _, e := range sp.Events() {
			ev = append(ev, e.Name)
		}
		fmt.Printf("  %-28s status=%s %q events=%v\n", sp.Name(), sp.Status().Code, sp.Status().Description, ev)
	}

	fmt.Println("\n== span limits ==")
	tp, sr = newTP()
	_, s = tp.Tracer("otellab").Start(ctx, "many-attributes")
	for i := 0; i < 200; i++ {
		s.SetAttributes(attribute.Int(fmt.Sprintf("k%03d", i), i))
	}
	s.End()
	sp := sr.Ended()[0]
	fmt.Printf("  set 200 attributes: kept=%d dropped=%d\n", len(sp.Attributes()), sp.DroppedAttributes())

	fmt.Println("\n== sampling with ParentBased(TraceIDRatioBased(0)) ==")
	tp, sr = newTP(sdktrace.WithSampler(sdktrace.ParentBased(sdktrace.TraceIDRatioBased(0))))
	tr = tp.Tracer("otellab")
	_, root := tr.Start(ctx, "root")
	fmt.Printf("  root span: sampled=%v recording=%v\n", root.SpanContext().IsSampled(), root.IsRecording())
	root.End()
	tid, _ := trace.TraceIDFromHex("0af7651916cd43dd8448eb211c80319c")
	sid, _ := trace.SpanIDFromHex("b7ad6b7169203331")
	remote := trace.ContextWithRemoteSpanContext(ctx, trace.NewSpanContext(trace.SpanContextConfig{TraceID: tid, SpanID: sid, TraceFlags: trace.FlagsSampled, Remote: true}))
	_, child := tr.Start(remote, "child-of-sampled-remote")
	fmt.Printf("  child of a sampled remote parent: sampled=%v trace=%s\n", child.SpanContext().IsSampled(), child.SpanContext().TraceID())
	child.End()
	fmt.Printf("  spans recorded: %d\n", len(sr.Ended()))

	fmt.Println("\n== lost context ==")
	tp, sr = newTP()
	tr = tp.Tracer("otellab")
	pctx, parent := tr.Start(ctx, "parent")
	_, good := tr.Start(pctx, "child-with-ctx")
	good.End()
	_, lost := tr.Start(context.Background(), "child-with-background")
	lost.End()
	parent.End()
	dump(sr)

	fmt.Println("\n== BatchSpanProcessor: when spans reach the exporter ==")
	exp := &countingExporter{}
	btp := sdktrace.NewTracerProvider(sdktrace.WithBatcher(exp))
	for i := 0; i < 3; i++ {
		_, s := btp.Tracer("otellab").Start(ctx, fmt.Sprintf("work-%d", i))
		s.End()
	}
	fmt.Printf("  exported right after End (default 5 s batch timeout): %d\n", exp.n.Load())
	for i := 3; i < 5; i++ {
		_, s := btp.Tracer("otellab").Start(ctx, fmt.Sprintf("work-%d", i))
		s.End()
	}
	if err := btp.ForceFlush(ctx); err != nil {
		log.Fatal(err)
	}
	fmt.Printf("  exported after tp.ForceFlush: %d\n", exp.n.Load())
	_, s5 := btp.Tracer("otellab").Start(ctx, "work-5")
	s5.End()
	fmt.Printf("  one more span ended, before Shutdown: %d\n", exp.n.Load())
	if err := btp.Shutdown(ctx); err != nil {
		log.Fatal(err)
	}
	fmt.Printf("  exported after tp.Shutdown: %d (exporter shut down: %v)\n", exp.n.Load(), exp.shut.Load())
	_, after := btp.Tracer("otellab").Start(ctx, "after-shutdown")
	fmt.Printf("  span started after Shutdown: recording=%v\n", after.IsRecording())
	after.End()

	fmt.Println("\n== stdouttrace exporter output (one span) ==")
	var buf bytes.Buffer
	sexp, err := stdouttrace.New(stdouttrace.WithWriter(&buf), stdouttrace.WithPrettyPrint(), stdouttrace.WithoutTimestamps())
	if err != nil {
		log.Fatal(err)
	}
	stp := sdktrace.NewTracerProvider(sdktrace.WithBatcher(sexp), sdktrace.WithResource(resource.NewSchemaless(attribute.String("service.name", "otellab"))))
	_, s = stp.Tracer("otellab").Start(ctx, "stdout-demo", trace.WithAttributes(attribute.String("order.id", "A-1")))
	s.End()
	_ = stp.Shutdown(ctx)
	os.Stdout.Write(buf.Bytes())
}
