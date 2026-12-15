package env_test

import (
	"bytes"
	"encoding/json"
	"fmt"
	"log/slog"
	"strings"
	"testing"

	"example.com/shop/internal/platform/env"
)

// naive is the first idea for a secret type: a string with a String method.
type naive string

func (naive) String() string { return env.Redacted }

// boxed is the second idea: a struct around a string, with a String method.
type boxed struct{ v string }

func (boxed) String() string { return env.Redacted }

type holder[T any] struct {
	Exported T
	hidden   T
}

func verdict(out, secret string) string {
	if strings.Contains(out, secret) {
		return "LEAK  " + out
	}
	return "ok    " + out
}

// TestSecretPrinting prints, for three secret types, what each printing path shows.
func TestSecretPrinting(t *testing.T) {
	const secret = "hunter2"
	row := func(name string, v any, inStruct any) {
		t.Logf("== %s", name)
		for _, verb := range []string{"%v", "%+v", "%s", "%q", "%#v", "%x", "%d"} {
			t.Logf("  fmt %-4s                 %s", verb, verdict(fmt.Sprintf(verb, v), secret))
		}
		t.Logf("  fmt %%+v of a struct      %s", verdict(fmt.Sprintf("%+v", inStruct), secret))
		t.Logf("  fmt %%#v of a struct      %s", verdict(fmt.Sprintf("%#v", inStruct), secret))
		t.Logf("  fmt.Errorf(%%v)           %s", verdict(fmt.Errorf("dial failed with %v", v).Error(), secret))
		j, err := json.Marshal(v)
		t.Logf("  json.Marshal             %s (err=%v)", verdict(string(j), secret), err)
		var text, js bytes.Buffer
		slog.New(slog.NewTextHandler(&text, &slog.HandlerOptions{ReplaceAttr: dropTime})).Info("m", "secret", v, "cfg", inStruct)
		slog.New(slog.NewJSONHandler(&js, &slog.HandlerOptions{ReplaceAttr: dropTime})).Info("m", "secret", v, "cfg", inStruct)
		t.Logf("  slog text handler        %s", verdict(strings.TrimSpace(text.String()), secret))
		t.Logf("  slog JSON handler        %s", verdict(strings.TrimSpace(js.String()), secret))
	}
	row("type naive string, with String()", naive(secret), holder[naive]{naive(secret), naive(secret)})
	row("type boxed struct{ v string }, with String()", boxed{secret}, holder[boxed]{boxed{secret}, boxed{secret}})
	s := env.NewSecret(secret)
	row("env.Secret (pointer inside; String, GoString, LogValue, MarshalText)", s, holder[env.Secret]{s, s})
	if s.Reveal() != secret {
		t.Fatal("Reveal lost the value")
	}
}

func dropTime(_ []string, a slog.Attr) slog.Attr {
	if a.Key == slog.TimeKey {
		return slog.Attr{}
	}
	return a
}

func TestReaderCollectsEveryError(t *testing.T) {
	r := env.NewReader(env.Map(map[string]string{"A_PORT": "eighty", "A_WAIT": "5 minutes", "B_KEY": ""}))
	a, b := r.Sub("A_"), r.Sub("B_")
	a.Int("PORT", 80)
	a.Duration("WAIT", 0)
	b.Secret("KEY")
	b.URL("URL")
	err := r.Err()
	t.Logf("one error value for 4 problems:\n%v", err)
	if n := strings.Count(err.Error(), "\n") + 1; n != 4 {
		t.Fatalf("want 4 lines, got %d", n)
	}
}
