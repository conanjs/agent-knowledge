#!/bin/sh
# T-65 lab: reflection limits on JDK 25 (strong encapsulation, --add-opens / --add-exports, trySetAccessible,
# named modules and opens, privateLookupIn, final fields, sun.misc.Unsafe warnings).
# Runs inside eclipse-temurin:25-jdk; this folder is mounted at /lab. Build output goes to cache/ (git-ignored).
set -u
cd /lab
rm -rf cache/build && mkdir -p cache/build out
java -version > out/00-java-version.txt 2>&1
run() { # run <file> <description> <command...>
  f=out/$1; shift; d=$1; shift
  { echo "# $d"; echo "\$ $*"; } > "$f"
  "$@" >> "$f" 2>&1; echo "exit=$?" >> "$f"
}
B=cache/build/unnamed
CP="java -cp $B ReflectLab"
OPEN_LANG="--add-opens java.base/java.lang=ALL-UNNAMED"

# --- class path (unnamed module) ---
run b1-build-unnamed.txt "compile ReflectLab (class path)" javac -d $B unnamed/ReflectLab.java
run r01-string-default.txt "String.value: canAccess, trySetAccessible, setAccessible, get; no flag" $CP string
run r02-uncaught-default.txt "String.value setAccessible(true) not caught; no flag" $CP uncaught
run r03-string-add-opens.txt "String.value with --add-opens java.base/java.lang=ALL-UNNAMED" java $OPEN_LANG -cp $B ReflectLab string
run r04-string-add-exports.txt "String.value with --add-exports java.base/java.lang=ALL-UNNAMED (exports, not opens)" java --add-exports java.base/java.lang=ALL-UNNAMED -cp $B ReflectLab string
run r05-uncaught-add-opens.txt "String.value not caught, with --add-opens" java $OPEN_LANG -cp $B ReflectLab uncaught
run r06-internal-default.txt "public method of jdk.internal.misc.VM (package not exported); no flag" $CP internal
run r07-internal-add-exports.txt "the same with --add-exports java.base/jdk.internal.misc=ALL-UNNAMED" java --add-exports java.base/jdk.internal.misc=ALL-UNNAMED -cp $B ReflectLab internal
run r08-internal-add-opens.txt "the same with --add-opens java.base/jdk.internal.misc=ALL-UNNAMED" java --add-opens java.base/jdk.internal.misc=ALL-UNNAMED -cp $B ReflectLab internal

D=cache/build/direct
run r09-direct-javac-default.txt "javac a static reference to jdk.internal.misc.VM; no flag" javac -d $D unnamed/DirectInternal.java
run r10-direct-javac-add-exports.txt "javac the same with --add-exports java.base/jdk.internal.misc=ALL-UNNAMED" javac --add-exports java.base/jdk.internal.misc=ALL-UNNAMED -d $D unnamed/DirectInternal.java
run r11-direct-run-default.txt "run that class without --add-exports" java -cp $D DirectInternal
run r12-direct-run-add-exports.txt "run it with --add-exports java.base/jdk.internal.misc=ALL-UNNAMED" java --add-exports java.base/jdk.internal.misc=ALL-UNNAMED -cp $D DirectInternal

run r13-own-classes.txt "the application's own classes: private, final instance, static final, record fields; no flag" $CP own
run r14-lookup-default.txt "MethodHandles.privateLookupIn on the app's class and on String; no flag" $CP lookup
run r15-lookup-add-opens.txt "privateLookupIn with --add-opens java.base/java.lang=ALL-UNNAMED" java $OPEN_LANG -cp $B ReflectLab lookup
run r16-illegal-access-permit.txt "the removed relaxation: --illegal-access=permit" java --illegal-access=permit -cp $B ReflectLab string
run r17-add-opens-unknown-module.txt "--add-opens with a misspelled module" java --add-opens java.bse/java.lang=ALL-UNNAMED -cp $B ReflectLab string
run r18-add-opens-unknown-package.txt "--add-opens with a misspelled package" java --add-opens java.base/java.lan=ALL-UNNAMED -cp $B ReflectLab string
run r19-jdk-java-options.txt "--add-opens from the JDK_JAVA_OPTIONS environment variable" env "JDK_JAVA_OPTIONS=$OPEN_LANG" java -cp $B ReflectLab string

M=cache/build/manifest
mkdir -p $M && printf 'Main-Class: ReflectLab\nAdd-Opens: java.base/java.lang\n' > $M/manifest.txt
run b2-build-jar.txt "jar with Add-Opens: java.base/java.lang in the manifest" sh -c "jar --create --file $M/app.jar --manifest $M/manifest.txt -C $B . && cd $M && jar --extract --file app.jar META-INF/MANIFEST.MF && cat META-INF/MANIFEST.MF"
run r20-manifest-java-jar.txt "java -jar app.jar (manifest Add-Opens applies)" java -jar $M/app.jar string
run r21-manifest-class-path.txt "the same jar on the class path, java -cp app.jar ReflectLab (manifest Add-Opens ignored)" java -cp $M/app.jar ReflectLab string

run r22-final-option-illegal.txt "JDK 26's --illegal-final-field-mutation=warn on JDK 25" java --illegal-final-field-mutation=warn -cp $B ReflectLab own
run r23-final-option-enable.txt "JDK 26's --enable-final-field-mutation=ALL-UNNAMED on JDK 25" java --enable-final-field-mutation=ALL-UNNAMED -cp $B ReflectLab own

run j1-jdeps-internals.txt "jdeps --jdk-internals on both class folders (static references only)" jdeps --jdk-internals $B $D

# --- sun.misc.Unsafe (JEP 471 / 498) ---
run u01-unsafe-ref.txt "get Unsafe.theUnsafe by reflection, call addressSize(); default" $CP unsafe-ref
run u02-unsafe-alloc-default.txt "allocateMemory twice; default (--sun-misc-unsafe-memory-access=warn)" $CP unsafe-alloc
run u03-unsafe-offset-default.txt "objectFieldOffset; default" $CP unsafe-offset
run u04-unsafe-alloc-allow.txt "allocateMemory with --sun-misc-unsafe-memory-access=allow" java --sun-misc-unsafe-memory-access=allow -cp $B ReflectLab unsafe-alloc
run u05-unsafe-alloc-debug.txt "allocateMemory with --sun-misc-unsafe-memory-access=debug" java --sun-misc-unsafe-memory-access=debug -cp $B ReflectLab unsafe-alloc
run u06-unsafe-alloc-deny.txt "allocateMemory with --sun-misc-unsafe-memory-access=deny" java --sun-misc-unsafe-memory-access=deny -cp $B ReflectLab unsafe-alloc

# --- named modules: lab.app reflects on lab.lib (four module-info variants) and on java.base ---
for v in closed exports opens-to-app open-module; do
  P=cache/build/mod/$v
  mkdir -p cache/build/src/$v/lab.lib
  cp -r modular/lib-src/lab cache/build/src/$v/lab.lib/ && cp modular/lib-module-info/$v/module-info.java cache/build/src/$v/lab.lib/
  run b3-build-module-$v.txt "compile lab.lib ($v) and lab.app" sh -c "cat cache/build/src/$v/lab.lib/module-info.java && javac -d $P/lab.lib \$(find cache/build/src/$v/lab.lib -name '*.java') && javac -p $P -d $P/lab.app \$(find modular/app -name '*.java') && echo built"
done
MP="java -p cache/build/mod"
run m1-closed.txt "lab.lib exports and opens nothing" $MP/closed -m lab.app/lab.app.Main
run m2-exports.txt "lab.lib: exports lab.lib.internal" $MP/exports -m lab.app/lab.app.Main
run m3-opens-to-app.txt "lab.lib: opens lab.lib.internal to lab.app" $MP/opens-to-app -m lab.app/lab.app.Main
run m4-open-module.txt "lab.lib: open module" $MP/open-module -m lab.app/lab.app.Main
run m5-closed-add-opens-app.txt "closed, with --add-opens lab.lib/lab.lib.internal=lab.app" java --add-opens lab.lib/lab.lib.internal=lab.app -p cache/build/mod/closed -m lab.app/lab.app.Main
run m6-closed-add-opens-unnamed.txt "closed, with --add-opens lab.lib/lab.lib.internal=ALL-UNNAMED (the caller is named)" java --add-opens lab.lib/lab.lib.internal=ALL-UNNAMED -p cache/build/mod/closed -m lab.app/lab.app.Main
run m7-closed-add-exports-app.txt "closed, with --add-exports lab.lib/lab.lib.internal=lab.app" java --add-exports lab.lib/lab.lib.internal=lab.app -p cache/build/mod/closed -m lab.app/lab.app.Main
run m8-java-lang-to-app.txt "closed, with --add-opens java.base/java.lang=lab.app" java --add-opens java.base/java.lang=lab.app -p cache/build/mod/closed -m lab.app/lab.app.Main
echo done
