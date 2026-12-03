#!/bin/sh
# Lab for knowledge/go/best-practices/package-and-api-design.md (GB-A2..GB-A6), rebuilt from the doc's description.
set -u
cd "$(dirname "$0")"
rm -rf m && mkdir -p m && cd m
cat > go.mod <<'EOF'
module lab.example/apilab

go 1.27.4
EOF
mkdir -p lib client emb opts depr user nilmap newexpr cmd/methods

# ---- version 1 of lib
cat > lib/lib.go <<'EOF'
package lib

type Store interface {
	Get(key string) (string, bool)
}

type Point struct {
	X, Y int
}
EOF
cat > client/client.go <<'EOF'
package client

import "lab.example/apilab/lib"

type memStore map[string]string

func (m memStore) Get(k string) (string, bool) { v, ok := m[k]; return v, ok }

var _ lib.Store = memStore{}

func Same(a, b lib.Point) bool { return a == b }
EOF
echo "== v1 build"; go build ./client && echo "v1 ok"

# ---- version 2: add a method to the interface
cat > lib/lib.go <<'EOF'
package lib

type Store interface {
	Get(key string) (string, bool)
	Delete(key string)
}

type Point struct {
	X, Y int
}
EOF
echo "== v2a (Delete added) build"; go build ./client; echo "exit=$?"

# ---- version 2: add a slice field
cat > lib/lib.go <<'EOF'
package lib

type Store interface {
	Get(key string) (string, bool)
}

type Point struct {
	X, Y int
	Tags []string
}
EOF
echo "== v2b (Tags added) build"; go build ./client; echo "exit=$?"
# restore v1
cat > lib/lib.go <<'EOF'
package lib

type Store interface {
	Get(key string) (string, bool)
}

type Point struct {
	X, Y int
}
EOF

# ---- GB-A4 embedding
cat > emb/emb.go <<'EOF'
package emb

import "sync"

type Cache struct {
	sync.Mutex
	m map[string]string
}

type SafeCache struct {
	mu sync.Mutex
	m  map[string]string
}

func (c *SafeCache) Get(k string) string { c.mu.Lock(); defer c.mu.Unlock(); return c.m[k] }
EOF
cat > cmd/methods/main.go <<'EOF'
package main

import (
	"fmt"
	"reflect"

	"lab.example/apilab/emb"
)

func names(t reflect.Type) []string {
	var out []string
	for i := 0; i < t.NumMethod(); i++ {
		out = append(out, t.Method(i).Name)
	}
	return out
}

func main() {
	fmt.Println("*emb.Cache", names(reflect.TypeFor[*emb.Cache]()))
	fmt.Println("*emb.SafeCache", names(reflect.TypeFor[*emb.SafeCache]()))
	fmt.Println("emb.Cache (value)", names(reflect.TypeFor[emb.Cache]()))
}
EOF
echo "== GB-A4 reflect"; go run ./cmd/methods
echo "== GB-A4 go doc"; go doc ./emb Cache

# ---- GB-A5 options vs config
cat > opts/opts.go <<'EOF'
package opts

type Server struct {
	addr    string
	retries int
}

func (s *Server) Retries() int { return s.retries }

type Option func(*Server)

func WithRetries(n int) Option { return func(s *Server) { s.retries = n } }

func NewWithOptions(addr string, opts ...Option) *Server {
	s := &Server{addr: addr, retries: 3}
	for _, o := range opts {
		o(s)
	}
	return s
}

type Config struct{ Retries int }

func NewWithConfig(addr string, c Config) *Server {
	s := &Server{addr: addr, retries: c.Retries}
	if s.retries == 0 {
		s.retries = 3
	}
	return s
}
EOF
cat > opts/opts_test.go <<'EOF'
package opts

import "testing"

var sink *Server

func TestZero(t *testing.T) {
	t.Logf("options WithRetries(0): %d", NewWithOptions("x", WithRetries(0)).Retries())
	t.Logf("config Retries:0: %d", NewWithConfig("x", Config{Retries: 0}).Retries())
	a := testing.AllocsPerRun(1000, func() { sink = NewWithOptions("x", WithRetries(0)) })
	b := testing.AllocsPerRun(1000, func() { sink = NewWithConfig("x", Config{Retries: 0}) })
	t.Logf("allocs options=%v config=%v", a, b)
}
EOF
echo "== GB-A5"; go test -v -run TestZero ./opts

# ---- GB-A6 deprecation, staticcheck SA1019 within one module
cat > depr/depr.go <<'EOF'
package depr

// Old returns the legacy score.
//
// Deprecated: use New, which handles negative inputs.
func Old() int { return 1 }

// New returns the score.
func New() int { return 2 }
EOF
cat > user/user.go <<'EOF'
package user

import "lab.example/apilab/depr"

func Score() int { return depr.Old() }
EOF
echo "== GB-A6 staticcheck (same module)"; staticcheck -version; staticcheck ./...; echo "exit=$?"
echo "== GB-A6 staticcheck -checks SA1019 only"; staticcheck -checks SA1019 ./...; echo "exit=$?"
echo "== go doc depr.Old"; go doc ./depr Old

# ---- nil map write
cat > nilmap/main.go <<'EOF'
package main

type Registry struct{ m map[string]int }

func main() {
	var r Registry
	r.m["a"] = 1
}
EOF
echo "== nil map"; go run ./nilmap 2>&1 | head -2

# ---- new(expr)
cat > newexpr/main.go <<'EOF'
package main

import "fmt"

type Config struct{ Retries *int }

func main() {
	c := Config{Retries: new(0)}
	fmt.Println(*c.Retries)
}
EOF
echo "== new(0)"; go run ./newexpr; echo "exit=$?"
echo "== go list"; go list ./...
