#!/bin/sh
# make-cert.sh: writes a throwaway self-signed certificate for localhost and 127.0.0.1 into certs/ (git-ignored), for the HTTPS cases.
# The key is a test key made on this machine for loopback servers only; it is never committed.
cd "$(dirname "$0")/.." && mkdir -p certs
[ -f certs/cert.pem ] && { echo "certs/cert.pem exists"; exit 0; }
openssl req -x509 -newkey rsa:2048 -nodes -keyout certs/key.pem -out certs/cert.pem -days 60 -subj /CN=localhost \
  -addext "subjectAltName=DNS:localhost,IP:127.0.0.1" 2>/dev/null && echo "wrote certs/cert.pem and certs/key.pem"
