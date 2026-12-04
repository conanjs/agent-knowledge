// covlab is a tiny CLI built with go build -cover. Each -mode exercises
// different code, or ends the process in a different way.
//
// T-200 re-run copy of ../main.go: identical except for the two modes
// notify-return and notify-exit (case G2), which catch SIGTERM with
// signal.NotifyContext and then return from main or call os.Exit(3).
package main

import (
	"context"
	"flag"
	"fmt"
	"log"
	"os"
	"os/signal"
	"runtime/coverage"
	"syscall"
	"time"

	"covlab/greet"
)

func main() {
	mode := flag.String("mode", "a", "a | b | c | panic | exit1 | fatal | sleep | snapshot | notify-return | notify-exit")
	name := flag.String("name", "", "name to greet")
	flag.Parse()
	switch *mode {
	case "a":
		fmt.Println(greet.Hello(*name, false))
	case "b":
		fmt.Println(greet.Hello(*name, true))
	case "c":
		fmt.Println(greet.Bye(*name))
	case "panic":
		fmt.Println(greet.Hello(*name, false))
		panic("boom")
	case "exit1":
		fmt.Println(greet.Hello(*name, true))
		os.Exit(1)
	case "fatal":
		fmt.Println(greet.Bye(*name))
		log.Fatal("fatal via log.Fatal")
	case "sleep":
		fmt.Println(greet.Hello(*name, false))
		time.Sleep(30 * time.Second)
	case "snapshot":
		// A long-running program can write its counters on demand.
		fmt.Println(greet.Hello(*name, true))
		dir := os.Getenv("SNAPDIR")
		if err := coverage.WriteMetaDir(dir); err != nil {
			fmt.Println("WriteMetaDir:", err)
		}
		if err := coverage.WriteCountersDir(dir); err != nil {
			fmt.Println("WriteCountersDir:", err)
		}
		panic("boom after snapshot")
	case "notify-return", "notify-exit":
		// G2: catch SIGTERM, then leave through main returning or os.Exit.
		ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGTERM)
		fmt.Println(greet.Hello(*name, false))
		fmt.Println("ready")
		select {
		case <-ctx.Done():
			fmt.Println("caught:", context.Cause(ctx))
		case <-time.After(30 * time.Second):
			fmt.Println("timeout: no signal")
		}
		stop()
		if *mode == "notify-exit" {
			fmt.Println("calling os.Exit(3)")
			os.Exit(3)
		}
		fmt.Println("returning from main")
	default:
		fmt.Println("unknown mode")
	}
}
