// covlab is a tiny CLI built with go build -cover. Each -mode exercises
// different code, or ends the process in a different way.
package main

import (
	"flag"
	"fmt"
	"log"
	"os"
	"runtime/coverage"
	"time"

	"covlab/greet"
)

func main() {
	mode := flag.String("mode", "a", "a | b | c | panic | exit1 | fatal | sleep | snapshot")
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
	default:
		fmt.Println("unknown mode")
	}
}
