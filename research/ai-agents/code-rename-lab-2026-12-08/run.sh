#!/bin/sh
# Rename the function cart.total.total to cart_total two ways and run the same check on each copy.
# Usage: sh run.sh   (needs python3 >= 3.10 and a POSIX sed; writes into ./out/)
set -u
here=$(cd "$(dirname "$0")" && pwd); out="$here/out"; rm -rf "$out"; mkdir -p "$out"
for v in base sed ast; do mkdir -p "$out/$v" && cp -r "$here/cart" "$here/check.py" "$out/$v/"; done
python3 -I -c "import re,pathlib,sys;print('word occurrences of total:',sum(len(re.findall(r'\btotal\b',p.read_text())) for p in pathlib.Path(sys.argv[1]).rglob('*.py')))" "$out/base/cart"
# Text rename: every whole word "total" (perl gives the same \b on macOS and Linux).
perl -pi -e 's/\btotal\b/cart_total/g' "$out/sed/cart/"*.py
echo "text rename changed: $(grep -ow cart_total "$out/sed/cart/"*.py | wc -l | tr -d ' ') occurrences"
# AST rename: definition, import name, calls and module-alias attribute only.
python3 -I "$here/rename_total.py" "$out/ast"
for v in base sed ast; do
  printf '%s: ' "$v"; (cd "$out/$v" && python3 -I -c "import sys;sys.path.insert(0,'.');exec(open('check.py').read())" 2>&1 | tail -1)
done
