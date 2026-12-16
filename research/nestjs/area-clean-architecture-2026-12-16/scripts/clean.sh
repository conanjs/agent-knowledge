#!/usr/bin/env bash
# Filter for every output file: removes colour codes and carriage returns, and replaces this
# machine's path to the repository (in any of its spellings) with <repo>.
sed -E -e 's/\x1b\[[0-9;]*[A-Za-z]//g' -e 's/\r$//' \
  -e 's#file:///?[^ "'"'"'()]*[\\/]research[\\/]+nestjs[\\/]+#<repo>/research/nestjs/#g' \
  -e 's#\b[A-Za-z]:[\\/]+[^ "'"'"'()]*[\\/]research[\\/]+nestjs[\\/]+#<repo>/research/nestjs/#g' \
  -e 's#/[^ "'"'"'()<]*/research/nestjs/#<repo>/research/nestjs/#g' \
  -e '/<repo>/ s#\\+#/#g' \
  -e 's/\(node:[0-9]+\)/(node:<pid>)/'
