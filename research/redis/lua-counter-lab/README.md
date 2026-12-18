# Redis Lua counter lab

`run.sh` checks the Redis behaviours used by `knowledge/redis/lua-scripts-atomic-counters.md`: an acquire/release
counter script with a limit and an absolute expiry, `INCR`/`DECR` on a missing key, `EXPIREAT` in the past, Lua
argument and return types, an error in the middle of a script, the script cache and `NOSCRIPT`.

Run: `./run.sh` (needs Docker).

Output on 2026-12-18, Redis 7.4.12 (`redis:7-alpine`), arm64:

```text
A acquire x5 (limit 3): 1 2 3 0 0
A value=3 ttl=899 expiretime=1797567124 exp=1797567124
A2 release x4: 2 1 0 -1  value=-1 ttl=899
B release on missing key -> 0; exists=0
C plain DECR on missing key -> -1; ttl=-1
C2 plain INCR on missing key -> 1; ttl=-1
D EXPIREAT in the past -> 1; exists=0
E type(ARGV[1]) for numeric arg -> string
F Lua 3.7 returned as -> 3; tostring keeps it -> 3.7
G compare string ARGV with number:
ERR user_script:1: attempt to compare number with string script: 35dd674f..., on @user_script:1.
H error mid-script:
ERR Unknown Redis command called from script script: 6a3bbefb..., on @user_script:1.
H value after error=1
I EVALSHA after SCRIPT LOAD -> 1
I EVALSHA unknown sha:
NOSCRIPT No matching script. Please use EVAL.
J return false -> []; table with a nil hole -> 1
K key not declared in KEYS (standalone):
-1
```
