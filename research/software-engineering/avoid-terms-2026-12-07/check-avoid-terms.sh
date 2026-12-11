#!/usr/bin/env bash
# check-avoid-terms.sh <glossary.md> [git diff args]; exit 1 if an added line uses an Avoid word.
set -euo pipefail
glossary=$1; shift
terms=$(awk -F'|' 'NR>2 && NF>5 {print $5}' "$glossary" | tr ',' '\n' | sed 's/^ *//; s/ *$//' | grep -v '^$')
status=0
while IFS= read -r t; do
  first=${t:0:1}; rest=${t:1}
  re="(^|[[:space:][:punct:][:digit:]])[$(printf %s "$first" | tr a-z A-Z)${first}]${rest}([[:upper:][:space:][:punct:][:digit:]]|$)"
  hits=$(git diff "$@" -U0 | grep -E '^\+[^+]' | grep -nE "$re" || true)
  if [ -n "$hits" ]; then echo "avoid-term '$t':"; echo "$hits"; status=1; fi
done <<< "$terms"
exit $status
