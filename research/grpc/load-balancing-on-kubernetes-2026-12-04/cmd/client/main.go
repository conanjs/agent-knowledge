// client: one channel to -target, calls UnaryCall every -interval for -duration (or -n times),
// and prints how many calls each pod answered, per -window and in total.
// -lb sets the service config's loadBalancingConfig (pick_first or round_robin).
package main

import (
	"context"
	"flag"
	"fmt"
	"log"
	"sort"
	"strings"
	"time"

	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"
	testgrpc "google.golang.org/grpc/interop/grpc_testing"
	testpb "google.golang.org/grpc/interop/grpc_testing"
	"google.golang.org/grpc/status"
)

func show(m map[string]int) string {
	keys := make([]string, 0, len(m))
	for k := range m {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	var b strings.Builder
	for _, k := range keys {
		fmt.Fprintf(&b, " %s=%d", k, m[k])
	}
	return fmt.Sprintf("pods=%d:%s", len(m), b.String())
}

func main() {
	target := flag.String("target", "", "gRPC target")
	lb := flag.String("lb", "pick_first", "pick_first or round_robin")
	n := flag.Int("n", 0, "number of calls (0 = use -duration)")
	duration := flag.Duration("duration", 0, "run for this long")
	interval := flag.Duration("interval", 50*time.Millisecond, "pause between calls in -duration mode")
	window := flag.Duration("window", 10*time.Second, "report window in -duration mode")
	flag.Parse()
	sc := fmt.Sprintf(`{"loadBalancingConfig": [{%q: {}}]}`, *lb)
	cc, err := grpc.NewClient(*target, grpc.WithTransportCredentials(insecure.NewCredentials()), grpc.WithDefaultServiceConfig(sc))
	if err != nil {
		log.Fatal(err)
	}
	defer cc.Close()
	c := testgrpc.NewTestServiceClient(cc)
	log.Printf("target=%s lb=%s", *target, *lb)
	total, win, errs := map[string]int{}, map[string]int{}, 0
	call := func() {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		r, err := c.UnaryCall(ctx, &testpb.SimpleRequest{})
		if err != nil {
			errs++
			log.Printf("error: %s", status.Code(err))
			return
		}
		total[r.GetServerId()]++
		win[r.GetServerId()]++
	}
	if *n > 0 {
		for i := 0; i < *n; i++ {
			call()
		}
	} else {
		start, next := time.Now(), time.Now().Add(*window)
		for time.Since(start) < *duration {
			call()
			if time.Now().After(next) {
				log.Printf("window t+%2.0fs %s", time.Since(start).Seconds(), show(win))
				win, next = map[string]int{}, next.Add(*window)
			}
			time.Sleep(*interval)
		}
	}
	log.Printf("total %s errors=%d", show(total), errs)
}
