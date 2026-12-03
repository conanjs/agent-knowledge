#!/bin/bash
# echo-q.sh: stands in for quiet.sh in a dry run of a pass.sh; prints the fully expanded command line (bash-quoted).
printf '"$QUIET"'; for a in "$@"; do printf ' %q' "$a"; done; echo
