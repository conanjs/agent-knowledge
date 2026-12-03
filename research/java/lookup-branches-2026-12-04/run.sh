#!/bin/sh
# T-65 lab: HttpClient timeouts, System.Logger and java.util.logging, modules and jlink.
# Runs inside eclipse-temurin:25-jdk; this folder is mounted at /lab. Build output and images go to cache/ (git-ignored).
set -u
cd /lab
rm -rf cache/build && mkdir -p cache/build out
java -version > out/00-java-version.txt 2>&1
run() { # run <file> <description> <command...>
  f=out/$1; shift; d=$1; shift
  { echo "# $d"; echo "\$ $*"; } > "$f"
  "$@" >> "$f" 2>&1; echo "exit=$?" >> "$f"
}
H="java httpclient/HttpTimeouts.java"
run h1-defaults.txt "defaults: no connect timeout, no request timeout" $H defaults
run h2-connect-timeout.txt "connectTimeout 500 ms to a non-routable address" $H connect 10.255.255.1:80 500
run h3-request-timeout.txt "request timeout 500 ms; the handler works 3 s before the headers" $H request 500
run h4-slow-body.txt "request timeout 1000 ms; headers at once, then 10 body bytes 300 ms apart (about 3 s)" $H slowbody 1000
run h5-no-timeout.txt "no request timeout; the handler works 3 s" $H notimeout

L="java logging/LogLab.java"
run l1-default.txt "System.Logger with the default backend (java.util.logging, default config)" $L
run l2-fine.txt "java.util.logging config: lab.orders at FINE, ConsoleHandler at ALL, JUL level names printed" java -Djava.util.logging.config.file=logging/fine.properties logging/LogLab.java
mkdir -p cache/build/finder && javac -d cache/build/finder logging/LabLoggerFinder.java && cp -r logging/finder/META-INF cache/build/finder/
run l3-custom-finder.txt "a System.LoggerFinder on the class path (ServiceLoader)" java -cp cache/build/finder logging/LogLab.java

# modules and jlink
J=cache/build/jlink
mkdir -p $J/mods
run j1-build.txt "compile and package the modular app" sh -c "javac -d $J/classes \$(find jlink/src -name '*.java') && jar --create --file $J/mods/lab.app.jar --main-class lab.app.Main -C $J/classes . && ls -l $J/mods"
run j2-jdeps.txt "jdeps --print-module-deps" jdeps --print-module-deps $J/mods/lab.app.jar
run j3-jlink.txt "jlink the modules jdeps printed, plus the app" jlink --module-path $J/mods --add-modules lab.app --strip-debug --no-header-files --no-man-pages --compress=2 --output $J/image
run j4-image.txt "the image: modules, size, and the app" sh -c "$J/image/bin/java --list-modules; echo; du -sk \$JAVA_HOME $J/image | sed 's#\$JAVA_HOME#JAVA_HOME#'; echo; $J/image/bin/java -m lab.app"
run j5-full-jdk.txt "the same app on the full JDK" java -p $J/mods -m lab.app
run j6-jlink-base-only.txt "jlink with java.base only, then run the app on it with the module path" sh -c "jlink --add-modules java.base --output $J/base-only && $J/base-only/bin/java -p $J/mods -m lab.app"
run j7-image-plus-logging.txt "jlink with java.logging added" sh -c "jlink --module-path $J/mods --add-modules lab.app,java.logging --strip-debug --no-header-files --no-man-pages --compress=2 --output $J/image-logging && $J/image-logging/bin/java -m lab.app; du -sk $J/image-logging"
echo done
