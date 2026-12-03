// Command importer uses the deprecated lib.Old from a second module.
package main

import (
	"fmt"

	"example.com/lib"
)

func main() {
	fmt.Println(lib.Old())
	fmt.Println(lib.New("importer"))
}
