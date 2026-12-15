package kernel

import "strconv"

// String formats an amount, e.g. "150 cents".
func (c Cents) String() string { return strconv.FormatInt(int64(c), 10) + " cents" }
