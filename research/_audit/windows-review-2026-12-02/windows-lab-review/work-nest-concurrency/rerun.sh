cd /lab
for p in probe-singleton-races probe-two-processes probe-await-kinds probe-middleware-root probe-request-context; do
  echo "=== $p"
  node dist/$p.js
done