package main

import (
	"fmt"
	"lab/client"
	"lab/emb"
)

func main() { fmt.Println(client.Use()); emb.Methods() }
