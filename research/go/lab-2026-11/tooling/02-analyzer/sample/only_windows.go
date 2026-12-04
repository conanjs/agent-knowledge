package main

import "os"

func windowsOnly(err error) bool { return os.IsNotExist(err) }
