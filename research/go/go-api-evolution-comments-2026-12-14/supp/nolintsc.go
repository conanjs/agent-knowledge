package supp

import "strings"

// TrimNolint silences SA4017 with golangci-lint's directive instead.
func TrimNolint(s string) string {
	strings.TrimSpace(s) //nolint:staticcheck // kept to compare the two directive syntaxes
	return s
}
