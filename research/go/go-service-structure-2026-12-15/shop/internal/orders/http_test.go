package orders_test

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"example.com/shop/internal/orders"
)

// stubPlacer stands in for the orders facade: the handler is tested alone.
type stubPlacer struct {
	got orders.PlaceInput
	err error
}

func (s *stubPlacer) PlaceOrder(_ context.Context, in orders.PlaceInput) (orders.Order, error) {
	s.got = in
	if s.err != nil {
		return orders.Order{}, s.err
	}
	return orders.Order{ID: 7, SKU: in.SKU, Qty: in.Qty, Total: 300, PaymentToken: "tok_secret"}, nil
}

var errOutOfStock = errors.New("out of stock")

func statusOf(err error) (int, string) {
	if errors.Is(err, errOutOfStock) {
		return http.StatusConflict, "out_of_stock"
	}
	return http.StatusInternalServerError, "internal_error"
}

func post(t *testing.T, h http.Handler, body string) (int, string) {
	t.Helper()
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/orders", strings.NewReader(body)))
	return rec.Code, strings.TrimSpace(rec.Body.String())
}

func TestCreateHandler(t *testing.T) {
	cfg := orders.Config{MaxQty: 100}
	const maxBody = 256
	cases := []struct {
		name, body string
		svcErr     error
		want       int
	}{
		{"valid request", `{"sku":"pen","qty":2,"unit_cents":150}`, nil, 201},
		{"unknown field", `{"sku":"pen","qty":2,"unit_cents":150,"total_cents":1}`, nil, 400},
		{"wrong type", `{"sku":"pen","qty":"two","unit_cents":150}`, nil, 400},
		{"second JSON value after the first", `{"sku":"pen","qty":2,"unit_cents":150}{"sku":"book"}`, nil, 400},
		{"not JSON", `sku=pen`, nil, 400},
		{"body of 1,000 bytes, limit 256", `{"sku":"` + strings.Repeat("a", 1000-10) + `"}`, nil, 413},
		{"three invalid fields", `{"sku":"PEN!","qty":0,"unit_cents":-5}`, nil, 422},
		{"facade returns out of stock", `{"sku":"pen","qty":2,"unit_cents":150}`, errOutOfStock, 409},
		{"facade returns an unknown error", `{"sku":"pen","qty":2,"unit_cents":150}`, errors.New("pq: connection refused"), 500},
	}
	for _, c := range cases {
		stub := &stubPlacer{err: c.svcErr}
		code, body := post(t, orders.CreateHandler(stub, cfg, maxBody, statusOf), c.body)
		t.Logf("%-34s -> %d %s", c.name, code, body)
		if code != c.want {
			t.Errorf("%s: status %d, want %d", c.name, code, c.want)
		}
		if strings.Contains(body, "tok_secret") || strings.Contains(body, "PaymentToken") || strings.Contains(body, "pq:") {
			t.Errorf("%s: response leaks an internal value: %s", c.name, body)
		}
	}
}

// The same unknown field with a decoder that does not call DisallowUnknownFields.
func TestUnknownFieldWithoutDisallow(t *testing.T) {
	stub := &stubPlacer{}
	lenient := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req orders.CreateRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, err.Error(), 400)
			return
		}
		o, _ := stub.PlaceOrder(r.Context(), req.Input())
		w.WriteHeader(201)
		json.NewEncoder(w).Encode(orders.NewResponse(o))
	})
	code, body := post(t, lenient, `{"sku":"pen","qty":2,"unit_cents":150,"total_cents":1}`)
	t.Logf("without DisallowUnknownFields  -> %d %s (total_cents:1 was ignored without a word)", code, body)
	if code != 201 {
		t.Fatalf("status %d, want 201", code)
	}
}

// What a client can set when the handler decodes straight into the domain type.
func TestDecodeIntoDomainType(t *testing.T) {
	body := `{"SKU":"pen","Qty":1,"ID":999,"Total":1,"PaymentToken":"forged"}`
	var o orders.Order
	err := json.NewDecoder(strings.NewReader(body)).Decode(&o)
	t.Logf("decoded into orders.Order: err=%v value=%+v", err, o)
	var req orders.CreateRequest
	dec := json.NewDecoder(strings.NewReader(body))
	dec.DisallowUnknownFields()
	err = dec.Decode(&req)
	t.Logf("decoded into orders.CreateRequest with DisallowUnknownFields: err=%v", err)
	if o.Total != 1 || o.PaymentToken != "forged" || err == nil {
		t.Fatal("expected the domain type to accept client-set fields and the DTO to reject them")
	}
}

func TestBodyIsReadOnlyToTheLimit(t *testing.T) {
	h := orders.CreateHandler(&stubPlacer{}, orders.Config{MaxQty: 100}, 256, statusOf)
	rec := httptest.NewRecorder()
	body := &countingReader{r: strings.NewReader(`{"sku":"` + strings.Repeat("a", 1<<20) + `"}`)}
	h.ServeHTTP(rec, httptest.NewRequest(http.MethodPost, "/orders", body))
	t.Logf("body offered: %d bytes; bytes the handler read before answering %d: %d", 1<<20+10, rec.Code, body.n)
	if rec.Code != 413 || body.n > 4096 {
		t.Fatalf("status %d, read %d bytes", rec.Code, body.n)
	}
}

type countingReader struct {
	r io.Reader
	n int
}

func (c *countingReader) Read(p []byte) (int, error) {
	n, err := c.r.Read(p)
	c.n += n
	return n, err
}
