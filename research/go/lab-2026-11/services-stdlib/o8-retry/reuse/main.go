// What the server receives when the same *http.Request (with a body) is sent twice.
package main

import (
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
)

func main() {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b, _ := io.ReadAll(r.Body)
		fmt.Printf("  server got %s with Content-Length %d and body %q\n", r.Method, r.ContentLength, b)
	}))
	defer srv.Close()
	for _, tc := range []struct {
		name string
		body io.Reader
	}{
		{"strings.Reader (NewRequest sets GetBody)", strings.NewReader("qty=2")},
		{"io.MultiReader (no GetBody)", io.MultiReader(strings.NewReader("qty=2"))},
	} {
		req, _ := http.NewRequest("PUT", srv.URL, tc.body)
		fmt.Printf("%s: GetBody set=%v ContentLength=%d\n", tc.name, req.GetBody != nil, req.ContentLength)
		for i := 1; i <= 2; i++ {
			resp, err := http.DefaultClient.Do(req)
			if err != nil {
				fmt.Printf("  attempt %d: error: %v\n", i, err)
				continue
			}
			resp.Body.Close()
			fmt.Printf("  attempt %d: %d\n", i, resp.StatusCode)
		}
	}
}
