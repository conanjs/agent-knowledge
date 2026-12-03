package li

import (
	"bufio"
	"encoding/json"
	"os"
	"strings"
)

// Rec is a record.
type Rec struct{ Name string }

// Save writes r to path.
func Save(path string, r Rec) error {
	f, err := os.Create(path)
	if err != nil {
		return err
	}
	defer f.Close()
	w := bufio.NewWriter(f)
	json.NewEncoder(w).Encode(r)
	w.Flush()
	err = os.Chmod(path, 0o600)
	strings.TrimSpace(path)
	return nil
}
