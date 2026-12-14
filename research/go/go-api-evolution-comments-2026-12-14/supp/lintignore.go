package supp

import "strings"

// Trim shows staticcheck's line-based directive; SA4017 reports a discarded
// call to a pure function.
func Trim(s string) string {
	//lint:ignore SA4017 kept to show a suppression that carries its reason
	strings.TrimSpace(s)
	//lint:ignore SA4017
	strings.ToUpper(s)
	//lint:ignore SA4017 nothing on the next line triggers SA4017
	s = strings.ToLower(s)
	strings.ToTitle(s)
	return s
}
