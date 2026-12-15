// Package httpapi holds what every HTTP handler of the service shares: the
// listener settings, strict JSON decoding of a request body, and the JSON
// error envelope. It knows nothing about any business area.
package httpapi

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"time"

	"example.com/shop/internal/platform/env"
)

// Config is what the HTTP listener needs. Variables: HTTP_ADDR,
// HTTP_MAX_BODY_BYTES, HTTP_READ_HEADER_TIMEOUT, HTTP_SHUTDOWN_TIMEOUT.
type Config struct {
	Addr              string
	MaxBodyBytes      int
	ReadHeaderTimeout time.Duration
	ShutdownTimeout   time.Duration
}

// LoadConfig reads the group; r already carries the owner's prefix.
func LoadConfig(r *env.Reader) Config {
	c := Config{
		Addr:              r.String("ADDR", ":8080"),
		MaxBodyBytes:      r.Int("MAX_BODY_BYTES", 1<<20),
		ReadHeaderTimeout: r.Duration("READ_HEADER_TIMEOUT", 5*time.Second),
		ShutdownTimeout:   r.Duration("SHUTDOWN_TIMEOUT", 10*time.Second),
	}
	if c.MaxBodyBytes <= 0 {
		r.Errorf("MAX_BODY_BYTES", "must be positive, got %d", c.MaxBodyBytes)
	}
	return c
}

// FieldError names one invalid field of a request.
type FieldError struct {
	Field   string `json:"field"`
	Problem string `json:"problem"`
}

// ErrorBody is the error DTO: the only JSON shape an error response has.
type ErrorBody struct {
	Error  string       `json:"error"`
	Detail string       `json:"detail,omitempty"`
	Fields []FieldError `json:"fields,omitempty"`
}

// WriteJSON writes v with the status code.
func WriteJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(v)
}

// WriteError writes the error DTO.
func WriteError(w http.ResponseWriter, status int, code string, fields ...FieldError) {
	WriteJSON(w, status, ErrorBody{Error: code, Fields: fields})
}

// DecodeJSON reads one JSON value from the request body into dst and writes
// the error response itself when it fails, returning false:
//   - the body is limited to maxBytes (413 beyond that),
//   - a field that dst does not declare is an error (400),
//   - anything after the first JSON value is an error (400).
func DecodeJSON(w http.ResponseWriter, r *http.Request, maxBytes int, dst any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, int64(maxBytes))
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	err := dec.Decode(dst)
	if err == nil {
		if _, err2 := dec.Token(); err2 != io.EOF {
			err = errors.New("unexpected data after the JSON value")
		}
	}
	if err == nil {
		return true
	}
	var tooBig *http.MaxBytesError
	if errors.As(err, &tooBig) {
		WriteError(w, http.StatusRequestEntityTooLarge, "body_too_large")
		return false
	}
	WriteJSON(w, http.StatusBadRequest, ErrorBody{Error: "bad_json", Detail: err.Error()})
	return false
}
