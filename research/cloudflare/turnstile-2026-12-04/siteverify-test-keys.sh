#!/bin/sh
# Calls Cloudflare siteverify with Cloudflare's published test secrets only (no real keys).
URL=https://challenges.cloudflare.com/turnstile/v0/siteverify
call() { printf '%-58s -> ' "$1"; shift; curl -s -X POST "$URL" "$@"; echo; }
call "JSON, pass secret 1x, dummy token" -H 'Content-Type: application/json' -d '{"secret":"1x0000000000000000000000000000000AA","response":"XXXX.DUMMY.TOKEN.XXXX","remoteip":"203.0.113.10"}'
call "form, pass secret 1x, dummy token" --data-urlencode secret=1x0000000000000000000000000000000AA --data-urlencode response=XXXX.DUMMY.TOKEN.XXXX
call "JSON, fail secret 2x, dummy token" -H 'Content-Type: application/json' -d '{"secret":"2x0000000000000000000000000000000AA","response":"XXXX.DUMMY.TOKEN.XXXX"}'
call "JSON, spent secret 3x, dummy token" -H 'Content-Type: application/json' -d '{"secret":"3x0000000000000000000000000000000AA","response":"XXXX.DUMMY.TOKEN.XXXX"}'
call "JSON, pass secret 1x, a non-dummy token" -H 'Content-Type: application/json' -d '{"secret":"1x0000000000000000000000000000000AA","response":"not-a-real-token"}'
call "JSON, empty secret, dummy token" -H 'Content-Type: application/json' -d '{"secret":"","response":"XXXX.DUMMY.TOKEN.XXXX"}'
call "JSON, pass secret 1x, no response field" -H 'Content-Type: application/json' -d '{"secret":"1x0000000000000000000000000000000AA"}'
call "JSON, made-up secret, a non-dummy token" -H 'Content-Type: application/json' -d '{"secret":"0x4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA","response":"probe"}'
