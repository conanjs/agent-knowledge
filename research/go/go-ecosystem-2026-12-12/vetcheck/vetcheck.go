// Package vetcheck holds code that go vet must reject: a generated
// protobuf message copied by value.
package vetcheck

import greetv1 "lab/gen/greet/v1"

// Copy dereferences a message, which copies its internal state.
func Copy(m *greetv1.SayHelloRequest) greetv1.SayHelloRequest {
	return *m
}
