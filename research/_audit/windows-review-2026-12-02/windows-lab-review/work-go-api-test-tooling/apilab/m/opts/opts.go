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
