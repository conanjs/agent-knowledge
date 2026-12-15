// Package ws is the WebSocket transport: a hub that keeps the open
// connections and fans one message out to all of them. It knows nothing about
// any business area; a module hands it bytes through an interface the module
// declares.
package ws

import (
	"context"
	"net/http"
	"sync"
	"sync/atomic"
	"time"

	"github.com/coder/websocket"

	"example.com/shop/internal/platform/env"
)

// Config is what the hub needs. Variables: WS_SEND_BUFFER, WS_WRITE_TIMEOUT.
type Config struct {
	SendBuffer   int           // messages queued per client before the client counts as too slow
	WriteTimeout time.Duration // limit for one write to one client
}

// LoadConfig reads the group; r already carries the owner's prefix.
func LoadConfig(r *env.Reader) Config {
	c := Config{SendBuffer: r.Int("SEND_BUFFER", 16), WriteTimeout: r.Duration("WRITE_TIMEOUT", 5*time.Second)}
	if c.SendBuffer < 1 {
		r.Errorf("SEND_BUFFER", "must be at least 1, got %d", c.SendBuffer)
	}
	return c
}

type client struct {
	send chan []byte
	kick context.CancelFunc // cancels the client's context: unblocks a write in progress
	slow atomic.Bool
}

// Hub fans messages out to every connected client.
type Hub struct {
	cfg     Config
	mu      sync.Mutex
	clients map[*client]struct{}
	closing bool
	done    chan struct{}
	wg      sync.WaitGroup

	queued  atomic.Int64 // messages put into a client's buffer
	dropped atomic.Int64 // clients disconnected because their buffer was full
}

// NewHub returns an empty hub.
func NewHub(cfg Config) *Hub {
	return &Hub{cfg: cfg, clients: map[*client]struct{}{}, done: make(chan struct{})}
}

// Stats is a snapshot of the hub's counters.
type Stats struct {
	Clients      int
	Queued       int64
	DroppedSlow  int64
	BufferPerCli int
}

// Stats returns the counters.
func (h *Hub) Stats() Stats {
	h.mu.Lock()
	defer h.mu.Unlock()
	return Stats{Clients: len(h.clients), Queued: h.queued.Load(), DroppedSlow: h.dropped.Load(), BufferPerCli: h.cfg.SendBuffer}
}

// Broadcast queues msg for every client and returns at once. It never waits
// for a client: one whose buffer is full is removed and disconnected.
func (h *Hub) Broadcast(msg []byte) {
	h.mu.Lock()
	defer h.mu.Unlock()
	for c := range h.clients {
		select {
		case c.send <- msg:
			h.queued.Add(1)
		default:
			delete(h.clients, c)
			c.slow.Store(true)
			c.kick()
			h.dropped.Add(1)
		}
	}
}

// ServeHTTP upgrades the request to a WebSocket and writes queued messages to
// it until the client leaves, falls behind, or the hub shuts down.
func (h *Hub) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	conn, err := websocket.Accept(w, r, nil)
	if err != nil {
		return // Accept has already written the HTTP error
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	c := &client{send: make(chan []byte, h.cfg.SendBuffer), kick: cancel}

	h.mu.Lock()
	if h.closing {
		h.mu.Unlock()
		conn.Close(websocket.StatusGoingAway, "server shutting down")
		return
	}
	h.clients[c] = struct{}{}
	h.wg.Add(1)
	h.mu.Unlock()
	defer h.wg.Done()
	defer func() {
		h.mu.Lock()
		delete(h.clients, c)
		h.mu.Unlock()
	}()

	// This endpoint only sends. CloseRead answers pings and close frames and
	// cancels gone when the peer goes away.
	gone := conn.CloseRead(ctx)
	for {
		select {
		case msg := <-c.send:
			wctx, wcancel := context.WithTimeout(ctx, h.cfg.WriteTimeout)
			err := conn.Write(wctx, websocket.MessageText, msg)
			wcancel()
			if err != nil {
				conn.CloseNow()
				return
			}
		case <-h.done:
			conn.Close(websocket.StatusGoingAway, "server shutting down")
			return
		case <-gone.Done():
			conn.CloseNow()
			return
		}
	}
}

// Shutdown tells every client that the server is going away (close code
// 1001) and waits until all connection goroutines have ended or ctx is done.
// http.Server.Shutdown does not do this for WebSocket connections.
func (h *Hub) Shutdown(ctx context.Context) error {
	h.mu.Lock()
	if !h.closing {
		h.closing = true
		close(h.done)
	}
	h.mu.Unlock()
	finished := make(chan struct{})
	go func() { h.wg.Wait(); close(finished) }()
	select {
	case <-finished:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}
