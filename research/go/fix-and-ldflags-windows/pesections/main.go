// pesections prints, for each PE file given, how many DWARF sections it has
// and how many COFF symbols its symbol table holds.
package main

import (
	"debug/pe"
	"fmt"
	"os"
	"strings"
)

func main() {
	for _, path := range os.Args[1:] {
		f, err := pe.Open(path)
		if err != nil {
			fmt.Println(path, "error:", err)
			continue
		}
		var dwarf []string
		for _, s := range f.Sections {
			if strings.HasPrefix(s.Name, ".debug_") || strings.HasPrefix(s.Name, ".zdebug_") {
				dwarf = append(dwarf, s.Name)
			}
		}
		fmt.Printf("%s: COFF symbols=%d, DWARF sections=%d %v\n", path, len(f.Symbols), len(dwarf), dwarf)
		f.Close()
	}
}
