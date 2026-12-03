package main

import "fmt"

type Config struct{ Retries *int }

func main() {
	c := Config{Retries: new(0)}
	fmt.Println(*c.Retries)
}
