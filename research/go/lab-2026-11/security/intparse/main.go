// Integers from untrusted input: silent wrap-around after a conversion against ParseInt with a bit size.
package main

import (
	"fmt"
	"strconv"
)

func main() {
	for _, in := range []string{"100", "3000000000", "-2147483649", "9223372036854775808"} {
		n, err := strconv.Atoi(in)
		fmt.Printf("%-20s Atoi=%d err=%v -> int32(n)=%d\n", in, n, err, int32(n))
		v, err := strconv.ParseInt(in, 10, 32)
		fmt.Printf("%-20s ParseInt(_,10,32)=%d err=%v\n", "", v, err)
	}
}
