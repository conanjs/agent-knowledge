set -e
cd /src
go mod init atomicasm >/dev/null 2>&1 || true
for v in v8.0 v8.1; do
  echo "== GOARM64=$v"
  GOOS=linux GOARCH=arm64 GOARM64=$v go build -o /tmp/a-$v .
  go tool objdump -s 'main\.(add|load|store)$' /tmp/a-$v
done
echo "== go help environment (GOARM64)"
go help environment | grep -n -A12 'GOARM64'
echo "== atomic_arm64.s Xadd64"
grep -n -A14 'TEXT ?Xadd64' /usr/local/go/src/internal/runtime/atomic/atomic_arm64.s
