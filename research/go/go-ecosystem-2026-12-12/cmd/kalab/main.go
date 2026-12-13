// Command kalab runs one gRPC keepalive scenario over real TCP on 127.0.0.1 and
// prints, with the time since the scenario started, every HTTP/2 PING and GOAWAY
// frame on the wire (read from a wrapper around the server's net.Conn), every
// client connectivity state change, and the result of each RPC.
//
//	kalab strikes    server EnforcementPolicy{MinTime: 1m, PermitWithoutStream: false},
//	                 idle client ClientParameters{Time: 1s, Timeout: 2s, PermitWithoutStream: true};
//	                 after the GOAWAY, one more RPC and 45 s more idle time
//	kalab mintime    server EnforcementPolicy{MinTime: 15s, PermitWithoutStream: true},
//	                 idle client {Time: 10s, Timeout: 2s, PermitWithoutStream: true}
//	kalab compliant  server EnforcementPolicy{MinTime: 5s, PermitWithoutStream: true},
//	                 idle client {Time: 10s, Timeout: 2s, PermitWithoutStream: true}; 60 s
//	kalab nostream   server defaults (no keepalive options), idle client
//	                 {Time: 10s, Timeout: 2s, PermitWithoutStream: false}; 60 s
//	kalab idle       server ServerParameters{MaxConnectionIdle: 5s}, client without keepalive
//	kalab age        server ServerParameters{MaxConnectionAge: 5s, MaxConnectionAgeGrace: 3s},
//	                 client holds a health Watch stream open, then makes a new RPC
package main

import (
	"context"
	"encoding/binary"
	"fmt"
	"net"
	"os"
	"sync"
	"sync/atomic"
	"time"

	"google.golang.org/grpc"
	"google.golang.org/grpc/connectivity"
	"google.golang.org/grpc/credentials/insecure"
	"google.golang.org/grpc/health"
	healthpb "google.golang.org/grpc/health/grpc_health_v1"
	"google.golang.org/grpc/keepalive"
	"google.golang.org/grpc/status"
)

var start = time.Now()

func logf(format string, args ...any) {
	fmt.Printf("[%6.1fs] %s\n", time.Since(start).Seconds(), fmt.Sprintf(format, args...))
}

// sniffer parses a byte stream of HTTP/2 frames (9-byte header: length, type,
// flags, stream ID) and reports PING (type 6) and GOAWAY (type 7) frames.
type sniffer struct {
	dir     string // "client->server" or "server->client"
	conn    int
	preface int // bytes of the client connection preface still to skip
	buf     []byte
}

func (s *sniffer) feed(p []byte) {
	if s.preface > 0 {
		n := min(s.preface, len(p))
		s.preface -= n
		p = p[n:]
	}
	s.buf = append(s.buf, p...)
	for len(s.buf) >= 9 {
		length := int(s.buf[0])<<16 | int(s.buf[1])<<8 | int(s.buf[2])
		if len(s.buf) < 9+length {
			return
		}
		typ, flags, payload := s.buf[3], s.buf[4], s.buf[9:9+length]
		switch typ {
		case 6:
			kind := "PING"
			if flags&1 != 0 {
				kind = "PING ACK"
			}
			logf("conn %d %s %s data=%x", s.conn, s.dir, kind, payload)
		case 7:
			last := binary.BigEndian.Uint32(payload[0:4]) & 0x7fffffff
			code := binary.BigEndian.Uint32(payload[4:8])
			logf("conn %d %s GOAWAY last-stream=%d code=%s debug=%q", s.conn, s.dir, last, h2code(code), payload[8:])
		}
		s.buf = s.buf[9+length:]
	}
}

func h2code(c uint32) string {
	switch c {
	case 0:
		return "NO_ERROR"
	case 0xb:
		return "ENHANCE_YOUR_CALM"
	}
	return fmt.Sprintf("0x%x", c)
}

type sniffConn struct {
	net.Conn
	in, out *sniffer
	mu      sync.Mutex
}

func (c *sniffConn) Read(p []byte) (int, error) {
	n, err := c.Conn.Read(p)
	c.mu.Lock()
	c.in.feed(p[:n])
	c.mu.Unlock()
	return n, err
}

func (c *sniffConn) Write(p []byte) (int, error) {
	c.mu.Lock()
	c.out.feed(p)
	c.mu.Unlock()
	return c.Conn.Write(p)
}

func (c *sniffConn) Close() error {
	logf("conn %d closed (server-side Close)", c.in.conn)
	return c.Conn.Close()
}

type sniffListener struct {
	net.Listener
	n atomic.Int32
}

func (l *sniffListener) Accept() (net.Conn, error) {
	c, err := l.Listener.Accept()
	if err != nil {
		return nil, err
	}
	id := int(l.n.Add(1))
	logf("conn %d accepted from the client", id)
	return &sniffConn{Conn: c,
		in:  &sniffer{dir: "client->server", conn: id, preface: 24},
		out: &sniffer{dir: "server->client", conn: id}}, nil
}

func watchState(ctx context.Context, cc *grpc.ClientConn) {
	s := cc.GetState()
	logf("client state %s", s)
	for cc.WaitForStateChange(ctx, s) {
		s = cc.GetState()
		logf("client state %s", s)
	}
}

func check(ctx context.Context, cc *grpc.ClientConn, what string) {
	resp, err := healthpb.NewHealthClient(cc).Check(ctx, &healthpb.HealthCheckRequest{})
	if err != nil {
		logf("%s: Check error code=%s msg=%q", what, status.Code(err), status.Convert(err).Message())
		return
	}
	logf("%s: Check -> %s", what, resp.GetStatus())
}

func main() {
	if len(os.Args) != 2 {
		fmt.Fprintln(os.Stderr, "usage: kalab strikes|mintime|compliant|nostream|idle|age")
		os.Exit(2)
	}
	scenario := os.Args[1]
	var sopts []grpc.ServerOption
	var copts []grpc.DialOption
	watchFor := 60 * time.Second
	switch scenario {
	case "strikes":
		sopts = append(sopts, grpc.KeepaliveEnforcementPolicy(keepalive.EnforcementPolicy{MinTime: time.Minute, PermitWithoutStream: false}))
		copts = append(copts, grpc.WithKeepaliveParams(keepalive.ClientParameters{Time: 1 * time.Second, Timeout: 2 * time.Second, PermitWithoutStream: true}))
	case "mintime":
		sopts = append(sopts, grpc.KeepaliveEnforcementPolicy(keepalive.EnforcementPolicy{MinTime: 15 * time.Second, PermitWithoutStream: true}))
		copts = append(copts, grpc.WithKeepaliveParams(keepalive.ClientParameters{Time: 10 * time.Second, Timeout: 2 * time.Second, PermitWithoutStream: true}))
	case "compliant":
		sopts = append(sopts, grpc.KeepaliveEnforcementPolicy(keepalive.EnforcementPolicy{MinTime: 5 * time.Second, PermitWithoutStream: true}))
		copts = append(copts, grpc.WithKeepaliveParams(keepalive.ClientParameters{Time: 10 * time.Second, Timeout: 2 * time.Second, PermitWithoutStream: true}))
	case "nostream":
		copts = append(copts, grpc.WithKeepaliveParams(keepalive.ClientParameters{Time: 10 * time.Second, Timeout: 2 * time.Second, PermitWithoutStream: false}))
	case "idle":
		sopts = append(sopts, grpc.KeepaliveParams(keepalive.ServerParameters{MaxConnectionIdle: 5 * time.Second}))
		watchFor = 15 * time.Second
	case "age":
		sopts = append(sopts, grpc.KeepaliveParams(keepalive.ServerParameters{MaxConnectionAge: 5 * time.Second, MaxConnectionAgeGrace: 3 * time.Second}))
		watchFor = 15 * time.Second
	default:
		fmt.Fprintln(os.Stderr, "unknown scenario", scenario)
		os.Exit(2)
	}

	tcp, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		panic(err)
	}
	srv := grpc.NewServer(sopts...)
	healthpb.RegisterHealthServer(srv, health.NewServer())
	go srv.Serve(&sniffListener{Listener: tcp})

	copts = append(copts, grpc.WithTransportCredentials(insecure.NewCredentials()))
	cc, err := grpc.NewClient("passthrough:///"+tcp.Addr().String(), copts...)
	if err != nil {
		panic(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	go watchState(ctx, cc)
	logf("scenario %s: server on real TCP 127.0.0.1 (port not recorded)", scenario)

	switch scenario {
	case "strikes":
		check(ctx, cc, "first RPC")
		// Wait until the connection has gone (GOAWAY), at most 90 s.
		gone := time.Now().Add(90 * time.Second)
		for cc.GetState() == connectivity.Ready && time.Now().Before(gone) {
			time.Sleep(100 * time.Millisecond)
		}
		time.Sleep(500 * time.Millisecond)
		check(ctx, cc, "RPC after the GOAWAY")
		watchFor = 45 * time.Second
	case "age":
		wctx, wcancel := context.WithCancel(ctx)
		defer wcancel()
		stream, err := healthpb.NewHealthClient(cc).Watch(wctx, &healthpb.HealthCheckRequest{})
		if err != nil {
			panic(err)
		}
		go func() {
			for {
				resp, err := stream.Recv()
				if err != nil {
					logf("Watch stream ended: code=%s msg=%q", status.Code(err), status.Convert(err).Message())
					return
				}
				logf("Watch stream: %s", resp.GetStatus())
			}
		}()
		time.Sleep(6500 * time.Millisecond)
		check(ctx, cc, "new RPC at 6.5s (after the age GOAWAY)")
	default:
		check(ctx, cc, "first RPC")
	}
	time.Sleep(watchFor)
	logf("end of scenario: client state %s", cc.GetState())
	cancel()
	cc.Close()
	srv.Stop()
	time.Sleep(100 * time.Millisecond)
}
