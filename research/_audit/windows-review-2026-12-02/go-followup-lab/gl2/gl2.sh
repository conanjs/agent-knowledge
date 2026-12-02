set -u
go version
mkdir -p /w/m/internal/greet/words && cd /w/m
printf 'module lab.example/fmtlab\n\ngo 1.27.4\n' > go.mod
printf 'package words\n\nconst Hi = "hi"\n' > internal/greet/words/words.go
clean() { cat > internal/greet/greet.go <<'EOF'
package greet

import (
	"fmt"
	"strings"

	"lab.example/fmtlab/internal/greet/words"
)

func Hello() string { return fmt.Sprint(strings.ToUpper(words.Hi)) }
EOF
rm -f internal/greet/bad.go; }
unsorted() { cat > internal/greet/greet.go <<'EOF'
package greet

import (
	"fmt"
	"lab.example/fmtlab/internal/greet/words"
	"strings"
)

func Hello() string { return fmt.Sprint(strings.ToUpper(words.Hi)) }
EOF
}
broken() { clean; printf 'package greet\n\nfunc Bad( {\n' > internal/greet/bad.go; }

GI="go run golang.org/x/tools/cmd/goimports@v0.53.0"
both() { out=$($GI -local lab.example/fmtlab -l . 2>&1) && test -z "$out"; echo "  A out=\$(... 2>&1) && test -z: exit $? out=[$out]"; }
stdo() { out=$($GI -local lab.example/fmtlab -l .) && test -z "$out"; echo "  B out=\$(...) && test -z: exit $? out=[$out]"; }
bare() { $GI -local lab.example/fmtlab -l . >/dev/null 2>&1; echo "  bare goimports -l: exit $?"; }

echo "## 1 clean tree, empty module cache, form A (go run downloads x/tools)"
clean; both
echo "## 2 clean tree, empty module cache again (GOMODCACHE=/w/mc2), form B"
GOMODCACHE=/w/mc2 bash -c "$(declare -f stdo); GI='$GI'; stdo"
echo "## 3 clean tree, cached"; both; stdo; bare
echo "## 4 unsorted imports, cached"; unsorted; both; stdo; bare
echo "## 5 syntax error, cached"; broken; both; stdo; bare
echo "## 6 tool directive: go get -tool, then go tool goimports with an empty module cache"
clean
GOFLAGS=-mod=mod go get -tool golang.org/x/tools/cmd/goimports@v0.53.0 >/dev/null 2>&1; echo "  go get -tool exit $?"
grep '^tool' go.mod
GOMODCACHE=/w/mc3 bash -c 'out=$(go tool goimports -local lab.example/fmtlab -l . 2>&1) && test -z "$out"; echo "  A with go tool, empty cache: exit $? out=[$(echo "$out" | head -3)]"'
GOMODCACHE=/w/mc4 bash -c 'out=$(go tool goimports -local lab.example/fmtlab -l .) && test -z "$out"; echo "  B with go tool, empty cache: exit $? out=[$out]"'
unsorted
out=$(go tool goimports -local lab.example/fmtlab -l .) && test -z "$out"; echo "  B with go tool, unsorted: exit $? out=[$out]"
broken
out=$(go tool goimports -local lab.example/fmtlab -l .) && test -z "$out"; echo "  B with go tool, syntax error: exit $? out=[$out]"
