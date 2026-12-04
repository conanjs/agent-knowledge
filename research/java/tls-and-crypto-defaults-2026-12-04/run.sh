#!/bin/sh
# T-118 lab. Runs inside eclipse-temurin:25-jdk; this folder is mounted at /lab.
# Keystores and their password live only in cache/ (git-ignored) and in this shell; nothing secret goes to out/.
set -u
cd /lab
K=cache/keys
rm -rf "$K" && mkdir -p "$K" out
KS_PASS=$(head -c 18 /dev/urandom | base64 | tr -d '/+='); export KS_PASS
java -version > out/00-java-version.txt 2>&1

# 1. A throwaway CA and a server certificate for DNS name localhost, signed by the CA
{
  echo "\$ keytool -genkeypair -alias ca -dname CN=Lab-CA -ext bc:c -keyalg EC -validity 2 -keystore $K/ca.p12 -storepass ***"
  keytool -genkeypair -alias ca -dname CN=Lab-CA -ext bc:c -keyalg EC -validity 2 -keystore $K/ca.p12 -storepass "$KS_PASS"
  echo "\$ keytool -genkeypair -alias server -dname CN=localhost -keyalg EC -validity 2 -keystore $K/server.p12 -storepass ***"
  keytool -genkeypair -alias server -dname CN=localhost -keyalg EC -validity 2 -keystore $K/server.p12 -storepass "$KS_PASS"
  echo "\$ keytool -certreq (server) | keytool -gencert -alias ca -ext san=dns:localhost | keytool -importcert (chain into server.p12)"
  keytool -exportcert -rfc -alias ca -keystore $K/ca.p12 -storepass "$KS_PASS" > $K/ca.pem
  keytool -importcert -noprompt -alias ca -file $K/ca.pem -keystore $K/server.p12 -storepass "$KS_PASS"
  keytool -certreq -alias server -keystore $K/server.p12 -storepass "$KS_PASS" \
    | keytool -gencert -rfc -alias ca -ext san=dns:localhost -ext eku=serverAuth -validity 2 -keystore $K/ca.p12 -storepass "$KS_PASS" > $K/server.pem
  keytool -importcert -noprompt -alias server -file $K/server.pem -keystore $K/server.p12 -storepass "$KS_PASS"
  echo "\$ keytool -importcert -noprompt -alias lab-ca -file ca.pem -keystore $K/trust.p12 -storepass ***"
  keytool -importcert -noprompt -alias lab-ca -file $K/ca.pem -keystore $K/trust.p12 -storepass "$KS_PASS"
  echo "\$ keytool -list -keystore $K/trust.p12 -storepass ***"
  keytool -list -keystore $K/trust.p12 -storepass "$KS_PASS"
  echo "\$ keytool -list -keystore $K/server.p12 -storepass ***"
  keytool -list -keystore $K/server.p12 -storepass "$KS_PASS"
  echo "$ keytool -J-Dkeystore.pkcs12.certProtectionAlgorithm=NONE -importcert -noprompt -alias lab-ca -file ca.pem -keystore $K/trust-plain.p12 -storepass ***"
  keytool -J-Dkeystore.pkcs12.certProtectionAlgorithm=NONE -importcert -noprompt -alias lab-ca -file $K/ca.pem -keystore $K/trust-plain.p12 -storepass "$KS_PASS"
} > out/01-keytool.txt 2>&1

java TlsLab.java defaults > out/02-defaults.txt 2>&1

# 2. The server, in the background
java TlsLab.java server $K/server.p12 8443 > out/03-server.txt 2>&1 &
for i in $(seq 1 60); do grep -q READY out/03-server.txt && break; sleep 0.5; done

case_() { # case_ <file> <description> <java options...>; the URL is the last argument
  f=out/$1; shift; d=$1; shift
  { echo "# $d"; echo "\$ java $* (passwords shown as ***)" | sed "s/$KS_PASS/***/g"; } > "$f"
  java "$@" >> "$f" 2>&1; echo "exit=$?" >> "$f"
}
U=https://localhost:8443/
TS="-Djavax.net.ssl.trustStore=$K/trust.p12 -Djavax.net.ssl.trustStorePassword=$KS_PASS"
case_ 04-default-truststore.txt "default truststore (cacerts): the lab CA is not in it" TlsLab.java client $U
case_ 05-custom-truststore.txt "custom truststore with password" -Djavax.net.ssl.trustStore=$K/trust.p12 -Djavax.net.ssl.trustStorePassword=$KS_PASS TlsLab.java client $U
case_ 06-custom-truststore-nopass.txt "custom PKCS12 truststore, no password given" -Djavax.net.ssl.trustStore=$K/trust.p12 TlsLab.java client $U
case_ 07-wrong-password.txt "custom truststore, wrong password" -Djavax.net.ssl.trustStore=$K/trust.p12 -Djavax.net.ssl.trustStorePassword=wrong TlsLab.java client $U
case_ 08-missing-truststore.txt "trustStore points to a missing file" -Djavax.net.ssl.trustStore=$K/nope.p12 TlsLab.java client $U
case_ 09-tls11-forced.txt "client forced to TLSv1.1" $TS -Djdk.tls.client.protocols=TLSv1.1 TlsLab.java client $U
case_ 10-ip-not-in-san.txt "connect by IP address; the certificate names only DNS localhost" $TS TlsLab.java client https://127.0.0.1:8443/
case_ 11-tls12-forced.txt "client forced to TLSv1.2" $TS -Djdk.tls.client.protocols=TLSv1.2 TlsLab.java client $U
case_ 17-plain-truststore-nopass.txt "truststore written with certProtectionAlgorithm=NONE, no password given" -Djavax.net.ssl.trustStore=$K/trust-plain.p12 TlsLab.java client $U
# handshake debug for the failing and passing cases (full raw output)
case_ 12-debug-default-truststore.txt "javax.net.debug=ssl:handshake, default truststore" -Djavax.net.debug=ssl:handshake TlsLab.java client $U
case_ 13-debug-custom-truststore.txt "javax.net.debug=ssl:handshake, custom truststore" -Djavax.net.debug=ssl:handshake $TS TlsLab.java client $U
case_ 14-debug-tls11.txt "javax.net.debug=ssl:handshake, TLSv1.1 forced" -Djavax.net.debug=ssl:handshake $TS -Djdk.tls.client.protocols=TLSv1.1 TlsLab.java client $U
{ echo "# PKCS12 settings in the image's conf/security/java.security"; grep -n -E "^#? ?keystore.pkcs12|^keystore.type" "$JAVA_HOME/conf/security/java.security"; } > out/15-java-security-pkcs12.txt 2>&1
kill %1 2>/dev/null
grep -l "$KS_PASS" out/* && echo "PASSWORD LEAKED INTO out/" || echo "no password in out/"
echo done
