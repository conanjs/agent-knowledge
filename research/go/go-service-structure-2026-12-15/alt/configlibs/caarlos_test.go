// Package configlibs runs one configuration library, github.com/caarlos0/env,
// on the same three questions the hand-written loader answers: groups with a
// prefix, a map in place of the process environment, and how many problems
// one call reports.
package configlibs

import (
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/caarlos0/env/v11"
)

type HTTP struct {
	Addr         string `env:"ADDR" envDefault:":8080"`
	MaxBodyBytes int    `env:"MAX_BODY_BYTES" envDefault:"1048576"`
}

type Payments struct {
	ProviderURL string        `env:"PROVIDER_URL,required"`
	APIKey      string        `env:"API_KEY,required"`
	Timeout     time.Duration `env:"TIMEOUT" envDefault:"2s"`
}

type Config struct {
	HTTP     HTTP     `envPrefix:"HTTP_"`
	Payments Payments `envPrefix:"PAYMENTS_"`
}

func TestGroupsPrefixAndMap(t *testing.T) {
	t.Parallel()
	var c Config
	err := env.ParseWithOptions(&c, env.Options{Environment: map[string]string{
		"HTTP_ADDR": ":9000", "PAYMENTS_PROVIDER_URL": "https://provider.example", "PAYMENTS_API_KEY": "lab-only-api-key",
	}})
	t.Logf("err=%v", err)
	t.Logf("parsed: %+v", c)
	if err != nil || c.HTTP.Addr != ":9000" || c.Payments.Timeout != 2*time.Second {
		t.Fatal("unexpected result")
	}
}

func TestThreeProblems(t *testing.T) {
	t.Parallel()
	var c Config
	err := env.ParseWithOptions(&c, env.Options{Environment: map[string]string{
		"HTTP_MAX_BODY_BYTES": "abc", "PAYMENTS_TIMEOUT": "2sec", "PAYMENTS_API_KEY": "lab-only-api-key",
	}})
	t.Logf("one call returned: %v", err)
	var agg env.AggregateError
	if errors.As(err, &agg) {
		t.Logf("errors.As(err, &env.AggregateError{}) = true, with %d errors inside", len(agg.Errors))
		for _, e := range agg.Errors {
			t.Logf("  %T: %v", e, e)
		}
	} else {
		t.Logf("not an AggregateError: %T", err)
	}
	_ = fmt.Sprint()
}
