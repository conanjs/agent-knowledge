// Example (i): one producer and one consumer moving ints through a channel
// of capacity 0, 1, 64 and 1024. Run:
// go test -run '^$' -bench . -benchmem -count 10 -cpu 1,8 -benchtime 200ms
package pipe

import (
	"fmt"
	"testing"
)

var sink int

func BenchmarkPipe(b *testing.B) {
	for _, c := range []int{0, 1, 64, 1024} {
		b.Run(fmt.Sprintf("cap=%d", c), func(b *testing.B) {
			ch := make(chan int, c)
			done := make(chan struct{})
			go func() {
				s := 0
				for v := range ch {
					s += v
				}
				sink = s
				close(done)
			}()
			for i := 0; i < b.N; i++ {
				ch <- i
			}
			close(ch)
			<-done
		})
	}
}
