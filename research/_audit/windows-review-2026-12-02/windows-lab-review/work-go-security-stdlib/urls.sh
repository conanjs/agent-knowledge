for u in \
 https://go.dev/ref/spec \
 https://pkg.go.dev/crypto/cipher \
 https://pkg.go.dev/crypto/subtle \
 https://pkg.go.dev/crypto/tls \
 https://pkg.go.dev/golang.org/x/crypto/x509roots/fallback \
 https://pkg.go.dev/net/http \
 https://pkg.go.dev/path/filepath \
 https://go.dev/doc/godebug \
 https://go.dev/doc/security/fips140 \
 https://go.dev/doc/go1.24 \
 https://go.dev/doc/go1.25 \
 https://go.dev/doc/go1.26 \
 https://go.dev/doc/go1.27 \
 https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html \
 https://www.rfc-editor.org/rfc/rfc9110 \
 https://github.com/golang/go/blob/go1.27.4/src/net/http/transport.go \
 https://pkg.go.dev/net/http/pprof \
 https://pkg.go.dev/expvar \
 https://pkg.go.dev/runtime/debug \
 https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/ \
 https://pkg.go.dev/golang.org/x/crypto/argon2 \
 https://pkg.go.dev/regexp \
 https://pkg.go.dev/regexp/syntax \
 https://pkg.go.dev/std ; do
  code=$(curl -s -o /dev/null -L -A 'Mozilla/5.0 (kb-review)' -w '%{http_code}' --max-time 30 "$u")
  echo "$code $u"
done
