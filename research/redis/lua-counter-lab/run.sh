#!/usr/bin/env bash
# Checks the Redis behaviours used by knowledge/redis/lua-scripts-atomic-counters.md.
# Needs Docker. Starts a throwaway redis:7-alpine container and removes it at the end.
set -euo pipefail
docker run -d --rm --name lua-counter-lab redis:7-alpine >/dev/null
trap 'docker stop lua-counter-lab >/dev/null' EXIT
sleep 2
R() { docker exec lua-counter-lab redis-cli "$@"; }
R INFO server | grep redis_version
NOW=$(date +%s); EXP=$((NOW + 900))
ACQ="local count = redis.call('INCR', KEYS[1]) redis.call('EXPIREAT', KEYS[1], ARGV[1]) if count > tonumber(ARGV[2]) then redis.call('DECR', KEYS[1]) return 0 end return count"
REL="if redis.call('EXISTS', KEYS[1]) == 1 then return redis.call('DECR', KEYS[1]) end return 0"
echo "A acquire x5 (limit 3): $(for i in 1 2 3 4 5; do printf '%s ' "$(R EVAL "$ACQ" 1 c:t "$EXP" 3)"; done)"
echo "A value=$(R GET c:t) ttl=$(R TTL c:t) expiretime=$(R EXPIRETIME c:t) exp=$EXP"
echo "A2 release x4: $(for i in 1 2 3 4; do printf '%s ' "$(R EVAL "$REL" 1 c:t)"; done) value=$(R GET c:t) ttl=$(R TTL c:t)"
echo "B release on missing key -> $(R EVAL "$REL" 1 c:missing); exists=$(R EXISTS c:missing)"
echo "C plain DECR on missing key -> $(R DECR c:raw); ttl=$(R TTL c:raw)"
echo "C2 plain INCR on missing key -> $(R INCR c:raw2); ttl=$(R TTL c:raw2)"
R SET c:past 5 >/dev/null; echo "D EXPIREAT in the past -> $(R EXPIREAT c:past $((NOW - 10))); exists=$(R EXISTS c:past)"
echo "E type(ARGV[1]) for numeric arg -> $(R EVAL 'return type(ARGV[1])' 0 42)"
echo "F Lua 3.7 returned as -> $(R EVAL 'return 3.7' 0); tostring keeps it -> $(R EVAL 'return tostring(3.7)' 0)"
echo "G compare string ARGV with number:"; R EVAL 'return ARGV[1] > 3' 0 10 2>&1 | head -1
echo "H error mid-script:"; R EVAL "redis.call('INCR', KEYS[1]) redis.call('NOSUCHCMD') return 1" 1 c:h 2>&1 | head -1; echo "H value after error=$(R GET c:h)"
SHA=$(R SCRIPT LOAD "$ACQ"); echo "I EVALSHA after SCRIPT LOAD -> $(R EVALSHA "$SHA" 1 c:i "$EXP" 3)"
echo "I EVALSHA unknown sha:"; R EVALSHA 0000000000000000000000000000000000000000 0 2>&1 | head -1
echo "J return false -> [$(R EVAL 'return false' 0)]; table with a nil hole -> $(R EVAL 'return {1,nil,3}' 0 | tr '\n' ' ')"
echo "K key not declared in KEYS (standalone):"; R EVAL "return redis.call('GET', 'c:t')" 0 2>&1 | head -1
