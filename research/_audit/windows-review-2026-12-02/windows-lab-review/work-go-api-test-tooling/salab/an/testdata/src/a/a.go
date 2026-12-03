package a

import (
	"os"
)

func f(err error) bool {
	return os.IsNotExist(err) // want `os.IsNotExist does not unwrap errors`
}
