#!/bin/sh
run() { echo "\$ $*"; sh -c "$*" 2>&1; echo "[exit $?]"; }
cd /src/app
rm -f go.mod go.sum color_string.go
run "go mod init lab.example/app >/dev/null 2>&1; cat go.mod"
echo "===== tool directive"
run "go get -tool golang.org/x/tools/cmd/stringer@v0.53.0 && grep -E '^(tool|require)' go.mod"
run "go tool stringer -type=Color . && head -1 color_string.go && ls color_string.go"
run "go generate ./... 2>&1 | head -3"
run "PATH=/usr/local/go/bin go generate ./... ; echo 'generate with go tool:' ; sed -i 's|//go:generate stringer|//go:generate go tool stringer|' main.go && PATH=/usr/local/go/bin go generate ./... && echo regenerated"
run "git init -q /src/app 2>/dev/null; cd /src/app && git add -A && git -c user.email=a@b -c user.name=lab commit -qm init && go generate ./... && git diff --exit-code --stat && echo 'generated files up to date'"
echo "===== go mod tidy -diff"
run "go mod tidy -diff; echo tidy-exit=\$?"
run "printf 'require golang.org/x/sync v0.25.0\n' >> go.mod; go mod tidy -diff | head -12; echo tidy-exit=\$?"
run "go mod tidy && go mod tidy -diff && echo tidy-clean"
echo "===== build flags"
run "go build -o /tmp/plain . && go build -trimpath -o /tmp/trim . && strings /tmp/plain | grep -c '/src/app' ; strings /tmp/trim | grep -c '/src/app'"
run "go version -m /tmp/plain | grep -E 'path|-trimpath|vcs|ldflags|CGO_ENABLED'"
run "go build -trimpath -ldflags='-X main.version=v1.4.0' -o /tmp/ver . && /tmp/ver"
run "go build -trimpath -ldflags='-s -w' -o /tmp/small . && ls -l /tmp/trim /tmp/small | awk '{print \$5, \$9}'"
run "go tool nm /tmp/trim | wc -l; go tool nm /tmp/small 2>&1 | head -2"
echo "===== static binaries"
run "CGO_ENABLED=1 go build -o /tmp/cgo1 . && file /tmp/cgo1 | cut -d, -f1-2,4-5; ldd /tmp/cgo1"
run "printf 'package main\nimport _ \"net\"\n' > net.go && CGO_ENABLED=1 go build -o /tmp/cgonet . && file /tmp/cgonet | cut -d, -f1-2,4-5; ldd /tmp/cgonet; CGO_ENABLED=0 go build -o /tmp/static . && file /tmp/static | cut -d, -f1-2,4-5; ldd /tmp/static; rm net.go"
