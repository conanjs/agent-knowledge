// GB-O9: report what was built, from the build information the go command embeds.
package main

import (
	"fmt"
	"runtime/debug"
)

func main() {
	bi, ok := debug.ReadBuildInfo()
	if !ok {
		fmt.Println("no build info")
		return
	}
	s := map[string]string{}
	for _, kv := range bi.Settings {
		s[kv.Key] = kv.Value
	}
	rev := s["vcs.revision"]
	if len(rev) > 12 {
		rev = rev[:12]
	}
	fmt.Printf("path=%s version=%s go=%s vcs=%q revision=%q time=%q modified=%q\n",
		bi.Main.Path, bi.Main.Version, bi.GoVersion, s["vcs"], rev, s["vcs.time"], s["vcs.modified"])
}
