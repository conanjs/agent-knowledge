// GB-O10: read and log the effective CPU and memory settings at start-up, and derive a
// memory limit from the cgroup when GOMEMLIMIT is not set.
package main

import (
	"fmt"
	"log/slog"
	"math"
	"os"
	"runtime"
	"runtime/debug"
	"strconv"
	"strings"
)

func cgroup(file string) string {
	b, err := os.ReadFile("/sys/fs/cgroup/" + file)
	if err != nil {
		return "unreadable"
	}
	return strings.TrimSpace(string(b))
}

// memLimitFromCgroup sets the Go memory limit to 90% of the cgroup v2 limit,
// unless GOMEMLIMIT is set or the container has no memory limit.
func memLimitFromCgroup() {
	if _, ok := os.LookupEnv("GOMEMLIMIT"); ok {
		return
	}
	max, err := strconv.ParseInt(cgroup("memory.max"), 10, 64) // "max" when unlimited
	if err != nil {
		return
	}
	debug.SetMemoryLimit(max / 10 * 9)
}

func limitString(v int64) string {
	if v == math.MaxInt64 {
		return "MaxInt64 (no limit)"
	}
	return fmt.Sprintf("%d (%.1f MiB)", v, float64(v)/(1<<20))
}

func main() {
	before := debug.SetMemoryLimit(-1) // a negative value only reads the current limit
	if len(os.Args) > 1 && os.Args[1] == "derive" {
		memLimitFromCgroup()
	}
	logger := slog.New(slog.NewTextHandler(os.Stdout, &slog.HandlerOptions{ReplaceAttr: func(g []string, a slog.Attr) slog.Attr {
		if a.Key == slog.TimeKey {
			return slog.Attr{}
		}
		return a
	}}))
	logger.Info("runtime settings",
		"cpu.max", cgroup("cpu.max"), "memory.max", cgroup("memory.max"),
		"NumCPU", runtime.NumCPU(), "GOMAXPROCS", runtime.GOMAXPROCS(0),
		"GOMEMLIMIT_env", os.Getenv("GOMEMLIMIT"),
		"memory_limit_at_start", limitString(before),
		"memory_limit_now", limitString(debug.SetMemoryLimit(-1)))
}
