package client

import "lab.example/apilab/lib"

type memStore map[string]string

func (m memStore) Get(k string) (string, bool) { v, ok := m[k]; return v, ok }

var _ lib.Store = memStore{}

func Same(a, b lib.Point) bool { return a == b }
