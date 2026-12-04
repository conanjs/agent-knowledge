package opts

import "time"

type Server struct {
	addr    string
	timeout time.Duration
	retries int
}

type Option func(*Server)

func WithTimeout(d time.Duration) Option { return func(s *Server) { s.timeout = d } }
func WithRetries(n int) Option           { return func(s *Server) { s.retries = n } }

func NewWithOptions(addr string, opts ...Option) *Server {
	s := &Server{addr: addr, timeout: 5 * time.Second, retries: 3}
	for _, o := range opts {
		o(s)
	}
	return s
}

type Config struct {
	Timeout time.Duration // 0 means 5s
	Retries int           // 0 means 3; cannot express "no retries"
}

func NewWithConfig(addr string, c Config) *Server {
	s := &Server{addr: addr, timeout: c.Timeout, retries: c.Retries}
	if s.timeout == 0 {
		s.timeout = 5 * time.Second
	}
	if s.retries == 0 {
		s.retries = 3
	}
	return s
}

func (s *Server) Retries() int { return s.retries }
