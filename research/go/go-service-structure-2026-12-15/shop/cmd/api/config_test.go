package main

import (
	"bytes"
	"context"
	"fmt"
	"log/slog"
	"strings"
	"testing"

	"example.com/shop/internal/platform/env"
)

func goodEnv() map[string]string {
	return map[string]string{
		"DATABASE_URL":          "postgres://shop:db-pass-1234@db.internal:5432/shop",
		"PAYMENTS_PROVIDER_URL": "https://provider.example",
		"PAYMENTS_API_KEY":      "lab-only-api-key",
	}
}

// Each subtest has its own map, so they run in parallel without sharing the
// process environment.
func TestLoadConfigInParallel(t *testing.T) {
	for _, addr := range []string{":8081", ":8082", ":8083"} {
		t.Run(addr, func(t *testing.T) {
			t.Parallel()
			m := goodEnv()
			m["HTTP_ADDR"] = addr
			cfg, err := loadConfig(env.Map(m))
			if err != nil || cfg.HTTP.Addr != addr {
				t.Fatalf("addr %q, err %v", cfg.HTTP.Addr, err)
			}
			t.Logf("subtest with HTTP_ADDR=%s read %s", addr, cfg.HTTP.Addr)
		})
	}
}

func TestDefaultsAndPrinting(t *testing.T) {
	cfg, err := loadConfig(env.Map(goodEnv()))
	if err != nil {
		t.Fatal(err)
	}
	plain := fmt.Sprintf("%+v", cfg)
	var buf bytes.Buffer
	slog.New(slog.NewJSONHandler(&buf, nil)).Info("configuration loaded", "config", cfg)
	t.Logf("fmt %%+v: %s", plain)
	t.Logf("slog JSON: %s", strings.TrimSpace(buf.String()))
	for _, secret := range []string{"db-pass-1234", "lab-only-api-key"} {
		if strings.Contains(plain, secret) || strings.Contains(buf.String(), secret) {
			t.Fatalf("the secret %q was printed", secret)
		}
	}
}

func TestThreeProblemsInOneError(t *testing.T) {
	m := goodEnv()
	delete(m, "DATABASE_URL")               // missing
	m["PAYMENTS_PROVIDER_URL"] = "provider" // not a URL
	m["PAYMENTS_TIMEOUT"] = "2sec"          // not a duration
	_, err := loadConfig(env.Map(m))
	if err == nil {
		t.Fatal("want an error")
	}
	t.Logf("loadConfig returned one error:\n%v", err)
	if n := strings.Count(err.Error(), "\n") + 1; n != 3 {
		t.Fatalf("want 3 lines, got %d", n)
	}
	if strings.Contains(err.Error(), "lab-only-api-key") {
		t.Fatal("the error text contains a secret")
	}
}

// run stops at the configuration: nothing is opened, nothing listens.
func TestRunStopsBeforeListening(t *testing.T) {
	var out, errOut bytes.Buffer
	err := run(context.Background(), env.Map(map[string]string{"HTTP_ADDR": ":0"}), &out, &errOut)
	t.Logf("run with an empty environment: %v", err)
	if err == nil || out.Len() != 0 {
		t.Fatalf("err=%v stdout=%q", err, out.String())
	}
}
