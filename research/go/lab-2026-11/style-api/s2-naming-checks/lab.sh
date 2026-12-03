# Runs inside golang:1.27.4 with /src = this folder (network allowed once to fetch the pinned tools).
# staticcheck: honnef.co/go/tools v0.8.2 (= Staticcheck 2026.2.2); revive: github.com/mgechev/revive v1.17.1.
set -u
SC="go run honnef.co/go/tools/cmd/staticcheck@v0.8.2"
RV="go run github.com/mgechev/revive@v1.17.1"
test -f go.mod || go mod init lab 2>&1
echo '$ cat go.mod'; cat go.mod
echo '$ go version'; go version
echo '$ staticcheck -version'; $SC -version
echo; echo '$ go build ./... && go vet ./...'; go build ./... && go vet ./... && echo "build and vet: no findings"
echo; echo '$ staticcheck ./...   (default checks)'; $SC ./...; echo "exit status $?"
echo; echo '$ staticcheck -checks inherit,ST1003,ST1016 ./...'; $SC -checks inherit,ST1003,ST1016 ./...; echo "exit status $?"
echo; echo '$ staticcheck -explain ST1016 | head -3'; $SC -explain ST1016 | head -3
echo; echo '$ revive ./...   (no config file: revive defaults)'; $RV ./...; echo "exit status $?"
