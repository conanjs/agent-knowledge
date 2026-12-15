// Package lazy is the rejected option "each package reads os.Getenv when it
// needs the value": the variable is read while a request is handled.
package lazy

import (
	"fmt"
	"net/http"
	"os"
)

// PayHandler looks the provider URL up on every request.
func PayHandler(w http.ResponseWriter, r *http.Request) {
	url := os.Getenv("PAYMENTS_PROVIDER_URL")
	if url == "" {
		http.Error(w, "internal error: PAYMENTS_PROVIDER_URL is not set", http.StatusInternalServerError)
		return
	}
	fmt.Fprintf(w, "would call %s\n", url)
}
