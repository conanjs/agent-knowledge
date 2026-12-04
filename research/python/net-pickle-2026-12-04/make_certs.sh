#!/bin/sh
# Makes throwaway test certificates for localhost into $1 (not committed: work/ is in .gitignore).
#   ca.pem:        a self-signed test CA (certificate authority) with keyUsage=keyCertSign,cRLSign
#   ca-noku.pem:   a test CA made with OpenSSL's req defaults only (no keyUsage extension)
#   aki.pem:       a localhost leaf signed by ca.pem, with Subject and Authority Key Identifiers
#   noaki.pem:     the same leaf without them
#   noku-leaf.pem: a localhost leaf like aki.pem, signed by ca-noku.pem
set -eu
export MSYS_NO_PATHCONV=1
d=$1; mkdir -p "$d"
new_ca() {  # name, extra req arguments
  name=$1; shift
  openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -days 2 \
    -subj "/CN=Lab Test CA $name" "$@" -keyout "$d/$name.key" -out "$d/$name.pem" 2>/dev/null
}
new_leaf() {  # name, ca name, extension file
  openssl req -new -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -subj "/CN=localhost" \
    -keyout "$d/$1.key" -out "$d/$1.csr" 2>/dev/null
  openssl x509 -req -in "$d/$1.csr" -CA "$d/$2.pem" -CAkey "$d/$2.key" -days 2 \
    -extfile "$d/$3" -out "$d/$1.pem" 2>/dev/null
}
new_ca ca -addext "keyUsage=critical,keyCertSign,cRLSign"
new_ca ca-noku
printf 'subjectAltName=DNS:localhost,IP:127.0.0.1\nsubjectKeyIdentifier=hash\nauthorityKeyIdentifier=keyid\n' > "$d/aki.ext"
printf 'subjectAltName=DNS:localhost,IP:127.0.0.1\nsubjectKeyIdentifier=none\nauthorityKeyIdentifier=none\n' > "$d/noaki.ext"
new_leaf aki ca aki.ext
new_leaf noaki ca noaki.ext
new_leaf noku-leaf ca-noku aki.ext
for f in ca ca-noku aki noaki noku-leaf; do
  echo "== $f.pem extensions"; openssl x509 -in "$d/$f.pem" -noout -text | grep -A1 "X509v3 [A-Z]" | grep -v "^--"
done
openssl version
