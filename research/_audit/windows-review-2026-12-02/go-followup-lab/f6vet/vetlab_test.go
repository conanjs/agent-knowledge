package vetlab

import "testing"

func TestSnapshot(t *testing.T) {
	if Snapshot(Counter{n: 1}) != 1 {
		t.Fatal("wrong")
	}
}
