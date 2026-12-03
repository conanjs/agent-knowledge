#!/bin/sh
# T-117 lab. Runs inside eclipse-temurin:25-jdk; the repo folder is mounted at /lab.
# Build output and the .ser streams go to cache/ (git-ignored); each case writes out/NN-*.txt.
set -u
cd /lab
B=cache/classes; D=cache/streams
rm -rf cache/classes cache/streams && mkdir -p "$B" "$D" out
java -version > out/00-java-version.txt 2>&1
javac -d "$B" src/com/other/Gadget.java src/com/example/DeserLab.java > out/01-javac.txt 2>&1
J="java -cp $B"; FACT='com.example.DeserLab$MergeFactory'; EAGER='com.example.DeserLab$EagerFactory'
case_() { # case_ <file> <description> <command...>
  f=out/$1; shift; d=$1; shift
  { echo "# $d"; echo "\$ $*"; } > "$f"
  "$@" >> "$f" 2>&1; echo "exit=$?" >> "$f"
}
case_ 02-write.txt "write the streams" $J com.example.DeserLab write $D
case_ 03-nofilter.txt "no filter: order then gadget" sh -c "$J com.example.DeserLab read $D/order.ser; $J com.example.DeserLab read $D/gadget.ser"
case_ 04-jvm-allowlist.txt "JVM-wide allow-list com.example.*;!*" sh -c "$J '-Djdk.serialFilter=com.example.*;!*' com.example.DeserLab read $D/order.ser; $J '-Djdk.serialFilter=com.example.*;!*' com.example.DeserLab read $D/gadget.ser"
case_ 05-jvm-no-bang.txt "JVM-wide com.example.* without !* (gadget is UNDECIDED)" $J '-Djdk.serialFilter=com.example.*' com.example.DeserLab read $D/gadget.ser
case_ 06-stream-allowlist.txt "per-stream filter, no JVM-wide filter" sh -c "$J com.example.DeserLab stream 'com.example.*;!*' $D/order.ser; $J com.example.DeserLab stream 'com.example.*;!*' $D/gadget.ser"
case_ 07-maxarray.txt "maxarray=1000 vs int[100000], then maxarray=100000" sh -c "$J com.example.DeserLab stream 'maxarray=1000' $D/array.ser; $J com.example.DeserLab stream 'maxarray=100000' $D/array.ser; $J com.example.DeserLab stream 'maxarray=100000;!*' $D/array.ser"
case_ 08-maxdepth.txt "maxdepth=10 vs a 50-node chain, then maxdepth=60" sh -c "$J com.example.DeserLab stream 'maxdepth=10' $D/deep.ser; $J com.example.DeserLab stream 'maxdepth=60' $D/deep.ser"
case_ 09-maxrefs-maxbytes.txt "maxrefs=100 and maxbytes=1000 vs 200 orders" sh -c "$J com.example.DeserLab stream 'maxrefs=100' $D/many.ser; $J com.example.DeserLab stream 'maxbytes=1000' $D/many.ser; $J com.example.DeserLab stream 'maxrefs=1000;maxbytes=100000' $D/many.ser"
case_ 10-jvm-limits.txt "JVM-wide limits only (no class patterns)" $J '-Djdk.serialFilter=maxdepth=10;maxarray=1000' com.example.DeserLab read $D/deep.ser
case_ 11-factory.txt "filter factory from jdk.serialFilterFactory: JVM-wide maxdepth=10 merged with stream com.example.*" sh -c "$J '-Djdk.serialFilter=maxdepth=10' '-Djdk.serialFilterFactory=$FACT' com.example.DeserLab stream 'com.example.*' $D/gadget.ser; $J '-Djdk.serialFilter=maxdepth=10' '-Djdk.serialFilterFactory=$FACT' com.example.DeserLab stream 'com.example.*' $D/deep.ser; $J '-Djdk.serialFilter=maxdepth=10' '-Djdk.serialFilterFactory=$FACT' com.example.DeserLab stream 'com.example.*' $D/order.ser"
case_ 11b-eager-factory.txt "pitfall: a factory that applies rejectUndecidedClass to the limits-only JVM-wide filter too: JVM-wide maxdepth=10 merged with stream com.example.*" sh -c "$J '-Djdk.serialFilter=maxdepth=10' '-Djdk.serialFilterFactory=$EAGER' com.example.DeserLab stream 'com.example.*' $D/gadget.ser; $J '-Djdk.serialFilter=maxdepth=10' '-Djdk.serialFilterFactory=$EAGER' com.example.DeserLab stream 'com.example.*' $D/deep.ser; $J '-Djdk.serialFilter=maxdepth=10' '-Djdk.serialFilterFactory=$EAGER' com.example.DeserLab stream 'com.example.*' $D/order.ser"
case_ 12-invalid-pattern.txt "invalid jdk.serialFilter value" $J '-Djdk.serialFilter=maxdepth=abc' com.example.DeserLab read $D/order.ser
case_ 13-late-calls.txt "setObjectInputFilter after readObject; setSerialFilterFactory after a stream exists" sh -c "$J com.example.DeserLab late-filter $D/order.ser; $J com.example.DeserLab late-factory $D/order.ser"
case_ 14-logging.txt "java.io.serialization logger at FINE" $J -Djava.util.logging.config.file=logging.properties '-Djdk.serialFilter=com.example.*;!*' com.example.DeserLab read $D/gadget.ser
echo done
