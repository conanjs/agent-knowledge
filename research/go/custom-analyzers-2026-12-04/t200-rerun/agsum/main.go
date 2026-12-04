// agsum summarizes a go build/vet -debug-actiongraph JSON file: one line per
// action whose Mode is "vet" and whose Package matches the prefix in os.Args[2],
// with every field except the dependency list, the times and the priority,
// then a count of vet actions with and without a command, and of the actions
// with a command split into packages that match the prefix and the others.
// T-200 re-run, case G4. Standard library only.
package main

import (
	"encoding/json"
	"fmt"
	"os"
	"sort"
	"strings"
)

func main() {
	b, err := os.ReadFile(os.Args[1])
	if err != nil {
		fmt.Println("read:", err)
		os.Exit(1)
	}
	var acts []map[string]any
	if err := json.Unmarshal(b, &acts); err != nil {
		fmt.Println("json:", err)
		os.Exit(1)
	}
	withCmd, without, cmdMatch := 0, 0, 0
	var cmdOther []string
	for _, a := range acts {
		if a["Mode"] != "vet" {
			continue
		}
		pkg, _ := a["Package"].(string)
		if a["Cmd"] != nil {
			withCmd++
			if strings.HasPrefix(pkg, os.Args[2]) {
				cmdMatch++
			} else {
				cmdOther = append(cmdOther, pkg)
			}
		} else {
			without++
		}
		if !strings.HasPrefix(pkg, os.Args[2]) {
			continue
		}
		keys := make([]string, 0, len(a))
		for k := range a {
			switch k {
			case "Deps", "Priority", "TimeReady", "TimeStart", "TimeDone":
				continue
			}
			keys = append(keys, k)
		}
		sort.Strings(keys)
		var parts []string
		for _, k := range keys {
			v, _ := json.Marshal(a[k])
			parts = append(parts, k+"="+string(v))
		}
		fmt.Println("  " + strings.Join(parts, " "))
	}
	fmt.Printf("  vet actions in the graph: %d with a command, %d without\n", withCmd, without)
	sort.Strings(cmdOther)
	fmt.Printf("  vet actions with a command: %d for packages starting with %q, %d for other packages: %s\n",
		cmdMatch, os.Args[2], len(cmdOther), strings.Join(cmdOther, " "))
}
