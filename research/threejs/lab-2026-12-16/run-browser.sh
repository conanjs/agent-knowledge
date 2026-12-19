#!/bin/sh
# Open one probe page in headless Chrome for up to $SECONDS_MAX seconds (default 60); the page
# POSTs its JSON to serve.mjs, which writes out/<page>.json. Start `node serve.mjs` first.
CHROME="${CHROME:-/c/Program Files/Google/Chrome/Application/chrome.exe}"
PROFILE="${PROFILE:-$(mktemp -d)}"
rm -f "out/$1.json"
timeout "${SECONDS_MAX:-60}" "$CHROME" --headless=new --user-data-dir="$PROFILE" ${CHROME_FLAGS} "http://127.0.0.1:5187/browser/$1.html" >/dev/null 2>&1
cat "out/$1.json" 2>/dev/null || echo "no result posted"
