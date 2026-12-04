// webhook: a validating admission webhook with only the standard library.
// It denies a Widget whose spec.color is "blue" and spec.size is above 5, and allows everything else
// (it is also registered for ConfigMaps, to show what a webhook outage does to unrelated writes).
package main

import (
	"encoding/json"
	"log"
	"net/http"
)

type review struct {
	APIVersion string    `json:"apiVersion"`
	Kind       string    `json:"kind"`
	Request    *request  `json:"request,omitempty"`
	Response   *response `json:"response,omitempty"`
}
type request struct {
	UID       string `json:"uid"`
	Kind      struct{ Kind string } `json:"kind"`
	Namespace string `json:"namespace"`
	Name      string `json:"name"`
	Operation string `json:"operation"`
	Object    struct {
		Spec struct {
			Size  int    `json:"size"`
			Color string `json:"color"`
		} `json:"spec"`
	} `json:"object"`
}
type response struct {
	UID     string  `json:"uid"`
	Allowed bool    `json:"allowed"`
	Status  *status `json:"status,omitempty"`
}
type status struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

func validate(w http.ResponseWriter, r *http.Request) {
	var rv review
	if err := json.NewDecoder(r.Body).Decode(&rv); err != nil || rv.Request == nil {
		http.Error(w, "bad AdmissionReview", http.StatusBadRequest)
		return
	}
	q := rv.Request
	resp := &response{UID: q.UID, Allowed: true}
	if q.Kind.Kind == "Widget" && q.Object.Spec.Color == "blue" && q.Object.Spec.Size > 5 {
		resp.Allowed = false
		resp.Status = &status{Code: 403, Message: "blue widgets are limited to size 5"}
	}
	log.Printf("webhook: %s %s %s/%s allowed=%v", q.Operation, q.Kind.Kind, q.Namespace, q.Name, resp.Allowed)
	rv.Request, rv.Response = nil, resp
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(rv)
}

func main() {
	http.HandleFunc("/validate", validate)
	http.HandleFunc("/healthz", func(w http.ResponseWriter, _ *http.Request) { w.Write([]byte("ok")) })
	log.Printf("webhook: listening on :8443")
	log.Fatal(http.ListenAndServeTLS(":8443", "/certs/tls.crt", "/certs/tls.key", nil))
}
