#!/bin/sh
# Usage: react-turnstile-defaults.sh <path to an installed @marsidev/react-turnstile package folder>
PKG="$1"
echo "version: $(node -p "require('$PKG/package.json').version")"
grep -oE '"refresh-expired":[a-zA-Z.]+\|\|"[a-z]+"|retry:[a-zA-Z.]+\|\|"[a-z]+"|"retry-interval":[a-zA-Z.]+\|\|[0-9e]+|"refresh-timeout":[a-zA-Z.]+\|\|"[a-z]+"' "$PKG/dist/index.js" | sort -u
