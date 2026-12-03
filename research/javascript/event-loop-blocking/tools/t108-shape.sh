#!/bin/sh
# t108-shape.sh: delay and loss on macOS loopback for ONE TCP port, for the browser download cases of tracker T-169.
# Run as:  sudo sh tools/t108-shape.sh <port>      (in a terminal where the owner types the admin password once)
#
# What it touches, and nothing else:
#   - dummynet pipes 18001 and 18002 (dnctl), deleted at the end;
#   - the pf sub-anchor com.apple/t108 holding two rules for lo0 and <port> only (evaluated by the existing
#     `dummynet-anchor "com.apple/*"` of /etc/pf.conf), flushed at the end; the main ruleset is never reloaded;
#   - only if pf is disabled at the start: pf is enabled with a reference token, released at the end.
#   It stops without changing anything if pf holds rules other than Apple's own anchors.
# Other traffic (internet, VPN, other loopback ports) does not match the rules.
#
# Control: the unprivileged pass writes one line into $CTL (default /tmp/t108/cond): "lo" (no delay), or
# "<one-way delay ms> <loss fraction>" (for example "10 0" or "25 0.01"), or "done" (tear down and exit).
# The script also tears down after MAX_S seconds (default 3600), on Ctrl-C, or on any exit.
set -u
P=${1:?usage: sudo sh t108-shape.sh <port>}
CTL=${CTL:-/tmp/t108/cond}; MAX_S=${MAX_S:-3600}; LOG=${LOG:-/tmp/t108/shape.log}
[ "$(id -u)" = 0 ] || { echo "run with sudo"; exit 1; }
mkdir -p "$(dirname "$CTL")"; chmod 1777 "$(dirname "$CTL")"
log() { echo "$(date '+%H:%M:%S') $*" | tee -a "$LOG"; }

state=$(pfctl -s info 2>/dev/null | awk '/^Status:/{print $2}')
log "pf status before: ${state:-unknown}"
pfctl -s rules 2>/dev/null | sed 's/^/  rule: /' | tee -a "$LOG"
# Only Apple's own anchors may be loaded (com.apple/*, com.apple.internet-sharing); anything else: stop and ask.
other=$(pfctl -s rules 2>/dev/null | grep -v 'anchor "com.apple' | grep -v '^$')
if [ -n "$other" ]; then log "STOP: pf has rules other than Apple's anchors; nothing changed. Ask the owner."; exit 2; fi
# Mode A (pf already enabled, Apple anchors only): load the two rules into the sub-anchor com.apple/t108, which the
# main ruleset's `dummynet-anchor "com.apple/*"` (from /etc/pf.conf) already evaluates. The main ruleset is not
# reloaded and pf is not enabled or disabled. Mode B (pf disabled): main ruleset /etc/pf.conf, enable with a token.
A=com.apple/t108; TOKEN=""; MODE=A
down() {
  pfctl -a "$A" -F all >/dev/null 2>&1
  dnctl pipe delete 18001 >/dev/null 2>&1; dnctl pipe delete 18002 >/dev/null 2>&1
  [ -n "$TOKEN" ] && pfctl -X "$TOKEN" >/dev/null 2>&1
  log "torn down (mode $MODE); anchor $A rules now: $(pfctl -a "$A" -s rules 2>/dev/null | wc -l | tr -d ' '); pf status: $(pfctl -s info 2>/dev/null | awk '/^Status:/{print $2}')"
}
trap 'down; exit 0' INT TERM
trap 'down' EXIT
dnctl pipe 18001 config delay 0; dnctl pipe 18002 config delay 0
printf 'dummynet in quick on lo0 proto tcp from any to any port %s pipe 18001\ndummynet in quick on lo0 proto tcp from any port %s to any pipe 18002\n' "$P" "$P" \
  | pfctl -q -a "$A" -f - || { log "could not load anchor $A"; exit 3; }
if [ "$state" != Enabled ]; then MODE=B; TOKEN=$(pfctl -E 2>&1 | awk '/Token/{print $NF}'); fi
log "shaping ready on lo0 port $P (mode $MODE, token ${TOKEN:-none}); waiting for $CTL"
pfctl -a "$A" -s dummynet 2>/dev/null | sed 's/^/  t108: /' | tee -a "$LOG"

last=""; t0=$(date +%s)
while :; do
  cur=$(cat "$CTL" 2>/dev/null)
  if [ "$cur" != "$last" ] && [ -n "$cur" ]; then
    case "$cur" in
      done) log "done requested"; break ;;
      lo) dnctl pipe 18001 config delay 0; dnctl pipe 18002 config delay 0; log "condition: loopback (no delay)" ;;
      *) set -- $cur; d=$1; l=${2:-0}
         dnctl pipe 18001 config delay "$d" plr "$l"; dnctl pipe 18002 config delay "$d" plr "$l"
         log "condition: one-way delay ${d} ms each direction, loss $l" ;;
    esac
    last=$cur
    echo "$cur" > "$CTL.applied"
  fi
  [ $(( $(date +%s) - t0 )) -ge "$MAX_S" ] && { log "time limit reached"; break; }
  sleep 0.5
done
exit 0
