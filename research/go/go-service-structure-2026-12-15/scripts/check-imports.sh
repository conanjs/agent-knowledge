#!/bin/sh
# Import rules that the compiler does not check. Run from the module root.
# A "business area" is a package directly under internal/ other than kernel,
# platform and queries. Exit 1 when a rule is broken.
set -u
mod=$(go list -m)
areas="orders inventory payments"
fail=0
list() { go list -f '{{.ImportPath}}{{range .Imports}} {{.}}{{end}}' "$@"; }
# Rule 1: a business area imports no other business area.
for a in $areas; do
  for b in $areas; do
    [ "$a" = "$b" ] && continue
    if list "./internal/$a/..." | grep -q " $mod/internal/$b\(/\| \|$\)"; then
      echo "RULE 1 BROKEN: internal/$a imports internal/$b"; fail=1
    fi
  done
done
# Rule 2: kernel and platform import no business area.
for b in $areas; do
  if list ./internal/kernel/... ./internal/platform/... | grep -q " $mod/internal/$b\(/\| \|$\)"; then
    echo "RULE 2 BROKEN: a kernel or platform package imports internal/$b"; fail=1
  fi
done
[ $fail -eq 0 ] && echo "import rules hold: areas do not import each other; kernel and platform import no area"
exit $fail
