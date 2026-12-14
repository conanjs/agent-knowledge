package supp

import "os"

// Cleanup removes files; every line shows one form of a //nolint directive.
func Cleanup(a, b, c, d, e, f, g string) {
	os.Remove(a) //nolint
	os.Remove(b) //nolint:errcheck
	os.Remove(c) //nolint:errcheck // best-effort cleanup; a leftover temp file is harmless
	os.Remove(d) // nolint:errcheck // a space after the slashes
	os.Remove(e) //nolint:all // suppress every linter on this line
	os.Remove(f) //nolint:errchek // misspelled linter name
	_ = g        //nolint:errcheck // nothing on this line to suppress
}
