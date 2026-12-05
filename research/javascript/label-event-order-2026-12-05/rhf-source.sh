#!/bin/sh
# Usage: sh rhf-source.sh <node_modules folder holding react-hook-form> > out-rhf-source.txt
# Prints the installed version and the code that decides whether a change or blur event validates.
set -e
pkg="$1/react-hook-form"
dist="$pkg/dist/index.esm.mjs"
echo "react-hook-form $(node -p "require('$pkg/package.json').version")"
echo "--- default options"
grep -n -A4 '^const defaultOptions' "$dist"
echo "--- skipValidation"
start=$(grep -n '^var skipValidation' "$dist" | cut -d: -f1)
sed -n "${start},$((start + 14))p" "$dist"
echo "--- onChange handler (shared by change and blur events): skip decision"
start=$(grep -n 'const isBlurEvent = event.type === EVENTS.BLUR' "$dist" | head -1 | cut -d: -f1)
sed -n "${start},$((start + 5))p" "$dist"
start=$(grep -n 'if (shouldSkipValidation) {' "$dist" | head -1 | cut -d: -f1)
sed -n "${start},$((start + 12))p" "$dist"
