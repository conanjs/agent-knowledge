#!/bin/sh
# Runs inside golang:1.27.4. The module is copied to /work so that root owns the git checkout;
# binaries go to /usr/local/bin so that they never sit untracked inside the checkout.
set -e
mkdir -p /work && cp /src/main.go /work/ && cd /work
go mod init example.com/orders 2>/dev/null
git init -q -b main && git config user.email lab@example.invalid && git config user.name lab
git add . && git commit -q -m "first" && git tag v1.2.3
echo "== go build at tag v1.2.3, clean tree";        go build -o /usr/local/bin/app . && app
echo "== go run";                                    go run .
echo "== an untracked file in the checkout";         touch notes.txt; go build -o /usr/local/bin/app . && app; rm notes.txt
echo "== an uncommitted edit";                       echo "// local edit" >> main.go; go build -o /usr/local/bin/app . && app
git commit -q -am "second"
echo "== one commit after the tag, clean tree";      go build -o /usr/local/bin/app . && app
echo "== go build -buildvcs=false";                  go build -buildvcs=false -o /usr/local/bin/app . && app
echo "== go version -m (vcs lines)";                 go build -o /usr/local/bin/app . && go version -m /usr/local/bin/app | grep -E 'vcs|^\s+mod'
echo "== go build in a checkout owned by another user"
mkdir -p /other && cp -r /work/. /other/ && chown -R 1000:1000 /other && cd /other && (go build -o /usr/local/bin/app . 2>&1 | head -3) || true
