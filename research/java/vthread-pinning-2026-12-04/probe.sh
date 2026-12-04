#!/usr/bin/env bash
# Runs INSIDE an eclipse-temurin container. /lab is this folder (read-only), /out the output folder.
# $1 = label (jdk21 or jdk25). Writes raw outputs to /out/$1-*.txt and recordings to /out/$1-*.jfr.
set -u
L=$1; O=/out; B=/tmp/classes; mkdir -p $B
{ java -version 2>&1; echo "uname: $(uname -srm)"; } > $O/$L-env.txt
javac -d $B /lab/src/Pinning.java > $O/$L-javac.txt 2>&1; echo "javac Pinning exit $?" >> $O/$L-javac.txt
if [ "$L" != jdk21 ]; then
  javac -d $B /lab/src/NativePin.java >> $O/$L-javac.txt 2>&1; echo "javac NativePin exit $?" >> $O/$L-javac.txt
fi
cases="monitor clinit plain"
for c in $cases; do
  for t in full short; do
    echo "### java -Djdk.tracePinnedThreads=$t -cp classes Pinning $c" > $O/$L-trace-$t-$c.txt
    java -Djdk.tracePinnedThreads=$t -cp $B Pinning $c >> $O/$L-trace-$t-$c.txt 2>&1; echo "exit $?" >> $O/$L-trace-$t-$c.txt
  done
  echo "### java -XX:StartFlightRecording:filename=$O/$L-jfr-$c.jfr,settings=default -cp classes Pinning $c" > $O/$L-jfr-$c.txt
  java -XX:StartFlightRecording:filename=$O/$L-jfr-$c.jfr,settings=default -cp $B Pinning $c >> $O/$L-jfr-$c.txt 2>&1; echo "exit $?" >> $O/$L-jfr-$c.txt
  echo "### jfr summary (VirtualThreadPinned line)" >> $O/$L-jfr-$c.txt
  jfr summary $O/$L-jfr-$c.jfr 2>&1 | grep -E "VirtualThreadPinned|Event Type" >> $O/$L-jfr-$c.txt
  echo "### jfr print --stack-depth 12 --events jdk.VirtualThreadPinned" >> $O/$L-jfr-$c.txt
  jfr print --stack-depth 12 --events jdk.VirtualThreadPinned $O/$L-jfr-$c.jfr >> $O/$L-jfr-$c.txt 2>&1
done
if [ "$L" != jdk21 ]; then
  for t in full short; do
    echo "### java -Djdk.tracePinnedThreads=$t --enable-native-access=ALL-UNNAMED -cp classes NativePin" > $O/$L-trace-$t-native.txt
    java -Djdk.tracePinnedThreads=$t --enable-native-access=ALL-UNNAMED -cp $B NativePin >> $O/$L-trace-$t-native.txt 2>&1; echo "exit $?" >> $O/$L-trace-$t-native.txt
  done
  echo "### java -XX:StartFlightRecording:filename=$O/$L-jfr-native.jfr,settings=default --enable-native-access=ALL-UNNAMED -cp classes NativePin" > $O/$L-jfr-native.txt
  java -XX:StartFlightRecording:filename=$O/$L-jfr-native.jfr,settings=default --enable-native-access=ALL-UNNAMED -cp $B NativePin >> $O/$L-jfr-native.txt 2>&1; echo "exit $?" >> $O/$L-jfr-native.txt
  echo "### jfr summary (VirtualThreadPinned line)" >> $O/$L-jfr-native.txt
  jfr summary $O/$L-jfr-native.jfr 2>&1 | grep -E "VirtualThreadPinned|Event Type" >> $O/$L-jfr-native.txt
  echo "### jfr print --stack-depth 12 --events jdk.VirtualThreadPinned" >> $O/$L-jfr-native.txt
  jfr print --stack-depth 12 --events jdk.VirtualThreadPinned $O/$L-jfr-native.jfr >> $O/$L-jfr-native.txt 2>&1
fi
# The event's definition in this JDK: name, fields, and whether default.jfc enables it, with its threshold
{ echo "### jfr metadata: the jdk.VirtualThreadPinned type"
  jfr metadata 2>&1 | awk '/class VirtualThreadPinned/,/^}/'
  echo "### default.jfc and profile.jfc settings for jdk.VirtualThreadPinned"
  for f in default profile; do echo "-- $f.jfc"; awk '/name="jdk.VirtualThreadPinned"/,/<\/event>/' $JAVA_HOME/lib/jfr/$f.jfc; done
} > $O/$L-jfr-metadata.txt 2>&1
