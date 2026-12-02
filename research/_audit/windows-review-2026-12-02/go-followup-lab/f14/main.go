package main

import (
	"debug/pe"
	"fmt"
	"os"
	"strings"
)

// Prints the version string and, with -inspect FILE..., the PE debug sections
// and COFF symbol count of each file.
var version = "dev"

func main() {
	if len(os.Args) > 2 && os.Args[1] == "-inspect" {
		for _, name := range os.Args[2:] {
			f, err := pe.Open(name)
			if err != nil {
				fmt.Println(name, err)
				continue
			}
			var dbg []string
			for _, s := range f.Sections {
				if strings.HasPrefix(s.Name, ".debug_") || strings.HasPrefix(s.Name, ".zdebug_") || strings.HasPrefix(s.Name, "/") {
					dbg = append(dbg, s.Name)
				}
			}
			st, _ := os.Stat(name)
			fmt.Printf("%s size=%d debugSections=%d symbols=%d\n", name, st.Size(), len(dbg), len(f.Symbols))
			f.Close()
		}
		return
	}
	fmt.Println("version:", version)
}
