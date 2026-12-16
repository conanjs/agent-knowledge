#!/usr/bin/env bash
# Filter for every output file: removes colour codes and carriage returns, and replaces this
# machine's path to the lab folder (in any of its spellings) with <lab>.
sed -E -e 's/\x1b\[[0-9;]*[A-Za-z]//g' -e 's/\r$//' \
  -e 's#file:///?[^ "'"'"'()]*service-structure-2026-12-16#<lab>#g' \
  -e 's#\b[A-Za-z]:[\\/]+[^ "'"'"'()]*service-structure-2026-12-16#<lab>#g' \
  -e 's#/[^ "'"'"'()]*service-structure-2026-12-16#<lab>#g' \
  -e '/<lab>/ s#\\+#/#g' \
  -e 's/\(node:[0-9]+\)/(node:<pid>)/'
