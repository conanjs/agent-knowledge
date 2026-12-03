// GB-O7: the order of shutdown steps. A request is in flight: its handler works for 200 ms,
// then queries the database. Shutdown starts 50 ms into the request.
// Order A: close the DB pool first, then the server. Order B: the server first, then the pool.
// The "database" is a minimal database/sql driver kept in this file (no network, no module).
package main

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"fmt"
	"io"
	"net"
	"net/http"
	"time"
)

// --- a tiny driver: every query returns one row with the value 42 ---
type drv struct{}
type conn struct{}
type stmt struct{}
type rows struct{ done bool }

func (drv) Open(string) (driver.Conn, error)            { return conn{}, nil }
func (conn) Prepare(string) (driver.Stmt, error)        { return stmt{}, nil }
func (conn) Close() error                               { return nil }
func (conn) Begin() (driver.Tx, error)                  { return nil, fmt.Errorf("no tx") }
func (stmt) Close() error                               { return nil }
func (stmt) NumInput() int                              { return 0 }
func (stmt) Exec([]driver.Value) (driver.Result, error) { return nil, fmt.Errorf("no exec") }
func (stmt) Query([]driver.Value) (driver.Rows, error)  { return &rows{}, nil }
func (*rows) Columns() []string                         { return []string{"v"} }
func (*rows) Close() error                              { return nil }
func (r *rows) Next(dest []driver.Value) error {
	if r.done {
		return io.EOF
	}
	r.done = true
	dest[0] = int64(42)
	return nil
}

func init() { sql.Register("fake", drv{}) }

var start time.Time

func logf(format string, a ...any) {
	fmt.Printf("  %4d ms  %s\n", time.Since(start).Round(10*time.Millisecond).Milliseconds(), fmt.Sprintf(format, a...))
}

func run(order string) {
	db, _ := sql.Open("fake", "")
	mux := http.NewServeMux()
	mux.HandleFunc("GET /order", func(w http.ResponseWriter, r *http.Request) {
		time.Sleep(200 * time.Millisecond) // business work before the query
		var v int
		if err := db.QueryRowContext(r.Context(), "SELECT 42").Scan(&v); err != nil {
			logf("handler: query failed: %v", err)
			http.Error(w, "internal error", http.StatusInternalServerError)
			return
		}
		fmt.Fprintf(w, "order total %d", v)
	})
	ln, _ := net.Listen("tcp", "127.0.0.1:0")
	srv := &http.Server{Handler: mux, ReadHeaderTimeout: 5 * time.Second}
	go srv.Serve(ln)

	start = time.Now()
	fmt.Println(order)
	result := make(chan string)
	go func() {
		resp, err := http.Get("http://" + ln.Addr().String() + "/order")
		if err != nil {
			result <- err.Error()
			return
		}
		b, _ := io.ReadAll(resp.Body)
		resp.Body.Close()
		result <- fmt.Sprintf("%d %q", resp.StatusCode, b)
	}()
	time.Sleep(50 * time.Millisecond)
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if order == "A: db.Close, then srv.Shutdown" {
		logf("db.Close: %v", db.Close())
		logf("srv.Shutdown: %v", srv.Shutdown(ctx))
	} else {
		logf("srv.Shutdown: %v", srv.Shutdown(ctx))
		logf("db.Close: %v", db.Close())
	}
	logf("client got: %s", <-result)
}

func main() {
	run("A: db.Close, then srv.Shutdown")
	run("B: srv.Shutdown, then db.Close")
}
