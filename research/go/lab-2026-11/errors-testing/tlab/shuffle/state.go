package shuffle

var registered []string

func Register(name string) { registered = append(registered, name) }
func Count() int           { return len(registered) }
