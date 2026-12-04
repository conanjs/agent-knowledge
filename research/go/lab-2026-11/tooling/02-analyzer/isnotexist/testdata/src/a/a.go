package a

import (
	"os"
)

func missing(err error) bool {
	return os.IsNotExist(err) // want `os.IsNotExist does not unwrap errors`
}

func exists(err error) bool {
	return os.IsExist(err) // another function: no report
}

type fakeOS struct{}

func (fakeOS) IsNotExist(error) bool { return false }

func shadowed(err error) bool {
	var os fakeOS
	return os.IsNotExist(err) // a method of a local type, not package os: no report
}
