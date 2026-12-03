#!/bin/sh
# resume-list.sh <area> <headless|windowed>: prints, one per line, the expanded quiet.sh command lines of that part of
# <area>/pass.sh whose output has no .rc of 0 yet (a dry run with echo-q.sh in place of quiet.sh). Added 2026-12-03.
LAB=$(cd "$(dirname "$0")/.." && pwd); area=$1; part=$2
tmp=$LAB/$area/.dry-$part.sh
if [ "$part" = headless ]; then awk '/^# WINDOWED/{exit} {print}' "$LAB/$area/pass.sh"; else
  awk 'BEGIN{s=1} /"\$Q"/{s=0} /^# WINDOWED/{w=1; next} (s && !w) || w {print}' "$LAB/$area/pass.sh"; fi \
  | sed 's#^Q="$LAB/tools/quiet.sh"#Q="$LAB/tools/echo-q.sh"#' > "$tmp"
(cd "$LAB" && sh "$tmp") | while IFS= read -r line; do
  base=$(printf '%s\n' "$line" | awk '{print $2}')
  base=$(eval "printf '%s' $base")
  [ -f "$base.rc" ] && [ "$(cat "$base.rc")" = 0 ] && continue
  printf '%s\n' "$line"
done
rm -f "$tmp"
