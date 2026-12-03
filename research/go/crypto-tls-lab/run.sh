#!/bin/sh
# Runs the crypto/TLS lab inside golang:1.27.4 (linux), with no network.
# Usage, from the folder that holds this script:
#   docker run --rm --network none -v "$PWD:/lab:ro" golang:1.27.4 sh /lab/run.sh > out/run-linux-amd64.txt 2>&1
set -u
echo "== $(date -u +%Y-%m-%dT%H:%M:%SZ) start; kernel $(uname -r); $(uname -m)"
go version
cp -r /lab /tmp/work && cd /tmp/work || exit 1
go build -trimpath -o /tmp/cryptolab . || exit 1

lab() { # lab <title> <env assignments or -> <args...>
  title=$1; envs=$2; shift 2
  printf '\n===== %s\n' "$title"
  if [ "$envs" = "-" ]; then /tmp/cryptolab "$@" 2>&1; else env $envs /tmp/cryptolab "$@" 2>&1; fi
  echo "exit=$?"
}

lab rand - rand
lab "rand, GODEBUG=cryptocustomrand=1" GODEBUG=cryptocustomrand=1 rand
lab aead - aead
lab hmac - hmac
lab sign - sign
lab kex - kex
lab pbkdf2 - pbkdf2
lab tls - tls
lab "tls, GODEBUG=tls10server=1 (a setting Go 1.27 removed)" GODEBUG=tls10server=1 tls

printf '\n===== go test -v -run TestSetGlobalRandom\n'
go test -count=1 -v -run TestSetGlobalRandom . 2>&1

printf '\n===== CA bundle of the image\n'
dpkg-query -W ca-certificates
echo "PEM blocks in /etc/ssl/certs/ca-certificates.crt: $(grep -c 'BEGIN CERTIFICATE' /etc/ssl/certs/ca-certificates.crt)"

lab gen - gen /tmp/pki
lab roots - roots /tmp/pki
lab "roots, SSL_CERT_FILE=<pki>/ca.pem" SSL_CERT_FILE=/tmp/pki/ca.pem roots /tmp/pki
lab "roots, SSL_CERT_FILE=<pki>/ca.pem, GODEBUG=x509sslcertoverrideplatform=0" "SSL_CERT_FILE=/tmp/pki/ca.pem GODEBUG=x509sslcertoverrideplatform=0" roots /tmp/pki

printf '\n===== crypto/rand with /dev/urandom and /dev/random removed\n'
rm -f /dev/urandom /dev/random
ls -l /dev/urandom /dev/random 2>&1
lab "rand, no /dev/urandom" - rand

echo
echo "== $(date -u +%Y-%m-%dT%H:%M:%SZ) end"
