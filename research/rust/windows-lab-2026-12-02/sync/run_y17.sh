set -u
cd /lab
./target/release/y17_shutdown &
pid=$!
sleep 1
kill -INT "$pid"
wait "$pid"
echo "exit=$?"
