# Shared helpers. Source from run.sh.
export MSYS_NO_PATHCONV=1
LABDIR="$(pwd -W 2>/dev/null || pwd)"
# psql_file <container> <file> [db]: run a SQL file with every input line echoed (-a), errors kept in order
psql_file() { docker exec "$1" bash -c "psql -U postgres -X -a -d ${3:-postgres} -f /lab/$2 2>&1"; }
# start_pg <name> <image> [server options...]: start a throwaway cluster with this folder mounted read-only at /lab
start_pg() {
  local name=$1 image=$2; shift 2
  docker rm -f -v "$name" >/dev/null 2>&1 || true
  docker run -d --name "$name" -e POSTGRES_HOST_AUTH_METHOD=trust -v "$LABDIR:/lab:ro" "$image" postgres "$@" >/dev/null
  # the entrypoint starts a temporary server first; wait for the second "ready" line
  for i in $(seq 1 90); do
    [ "$(docker logs "$name" 2>&1 | grep -c 'database system is ready to accept connections')" -ge 2 ] && return 0
    sleep 1
  done
  echo "not ready: $name"; docker logs "$name" 2>&1 | tail -20; return 1
}
