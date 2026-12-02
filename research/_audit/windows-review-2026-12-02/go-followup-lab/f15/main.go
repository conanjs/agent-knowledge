package main

import (
	"fmt"
	"net"
	"os/user"
)

func main() {
	addrs, err := net.LookupHost("localhost")
	u, uerr := user.Current()
	fmt.Println(addrs, err, u != nil, uerr)
}
