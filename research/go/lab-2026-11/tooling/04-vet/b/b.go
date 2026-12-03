package b

import "lab.example/vetlab/b/logx"

// Report calls the wrapper in another package with a wrong verb.
func Report() { logx.Logf("%d items", "three") }
