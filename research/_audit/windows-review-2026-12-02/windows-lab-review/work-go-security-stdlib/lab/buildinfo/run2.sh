set -u
mkdir -p /w && cd /w
git init -q && git config user.email lab@example.com && git config user.name lab
go mod init example.com/orders >/dev/null 2>&1
cp /src/buildinfo/main.go.txt main.go
git add . && git commit -qm init && git tag v1.2.3
echo "-- tag v1.2.3 clean";      go build -o /tmp/app . && /tmp/app
echo x > untracked.txt
echo "-- untracked file";        go build -o /tmp/app . && /tmp/app
rm untracked.txt
echo "// edit" >> main.go
echo "-- uncommitted edit";      go build -o /tmp/app . && /tmp/app
git checkout -q main.go
git commit -q --allow-empty -m next
echo "-- one commit after tag";  go build -o /tmp/app . && /tmp/app
echo "-- go run";                go run .
echo "-- -buildvcs=false";       go build -buildvcs=false -o app2 . && /tmp/app2
echo "-- go version -m";         go version -m /tmp/app | grep -E 'vcs|mod\s'
chown -R nobody /w
echo "-- checkout owned by another user"; go build -o /tmp/app3 . 2>&1 | head -5
