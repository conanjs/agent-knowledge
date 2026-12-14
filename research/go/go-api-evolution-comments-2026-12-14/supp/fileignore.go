// File-wide directives sit near the top of the file, as staticcheck's docs advise.

//lint:file-ignore SA4017 this file collects discarded calls on purpose
//lint:file-ignore SA1019 nothing in this file is deprecated

package supp

import "strings"

// TrimAll discards a pure call, covered by the file-wide directive.
func TrimAll(s string) string {
	strings.TrimSpace(s)
	return s
}
