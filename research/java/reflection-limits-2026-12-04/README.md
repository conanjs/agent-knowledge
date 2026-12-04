# Lab: reflection limits on Temurin 25 (T-65)

Run on 2026-12-04 (local, UTC+7; 2026-12-04 00:4x UTC) on Windows 11 Pro with Docker Desktop (engine 29.9.2, linux/amd64), in one container, `j2-reflect`, removed by `--rm`. No timing is recorded: other labs shared the machine, and every finding here is an error text, a printed value or an exit code.

What it shows: deep reflection into a JDK class failing under strong encapsulation (JEP 403) and `--add-opens` fixing it; `--add-opens` vs `--add-exports` at compile time and run time; `trySetAccessible` and `canAccess`; reflection on the application's own classes (private, final, static final and record fields); reflection between two named modules with four `module-info` variants and three command-line options; `MethodHandles.privateLookupIn`; the obsolete `--illegal-access`; misspelled `--add-opens` values; `JDK_JAVA_OPTIONS` and the `Add-Opens` manifest attribute; JDK 26's final-field options on JDK 25; the `sun.misc.Unsafe` memory-access warning (JEP 498) and its four modes; `jdeps --jdk-internals`.

Note on commit `aa9409a`: its message says "47 cases". The real count is 38 run cases (`r01`–`r23`, `u01`–`u06`, `m1`–`m8`, `j1`), plus 6 build steps (`b1`, `b2`, four `b3`) and `00-java-version.txt`: 45 output files in `out/`.

## Download

| Name | Version | Size | Note |
|---|---|---|---|
| `eclipse-temurin:25-jdk` | Temurin 25.0.5.1+2 (`out/00-java-version.txt`), digest `sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` | 587,433,082 bytes on disk | Already local (the T-117 pull). Nothing else downloaded. |

## Files

- `unnamed/ReflectLab.java`: class-path program, one mode per run (`string`, `uncaught`, `internal`, `own`, `lookup`, `unsafe-ref`, `unsafe-alloc`, `unsafe-offset`). Each step prints `<step>: OK <detail>` or `<step>: <exception class>: <message>`; `uncaught` lets the exception reach `main` to show the stack trace an application gets.
- `unnamed/DirectInternal.java`: a static (compile-time) call to `jdk.internal.misc.VM.isBooted()`.
- `modular/lib-src/lab/lib/internal/Secret.java`: a class with a `private String token` and a `public static hello()`.
- `modular/lib-module-info/{closed,exports,opens-to-app,open-module}/module-info.java`: four declarations of module `lab.lib`.
- `modular/app/`: module `lab.app` (`requires lab.lib`); `Main` reaches `Secret` only through `Class.forName`, so it compiles against every variant, then tries a public method, `setAccessible` + `get`, `trySetAccessible`, `privateLookupIn` + `findVarHandle`, and `String.value`.
- `run.sh`: every case; one file per case in `out/`, each starting with a description and the command and ending with `exit=<code>`.
- `sources.md`: the official pages read for the deep dive, with the date.

## Command

```sh
cd research/java/reflection-limits-2026-12-04
MSYS_NO_PATHCONV=1 docker run --rm --name j2-reflect -v "$(pwd -W):/lab" eclipse-temurin:25-jdk sh /lab/run.sh
```

Estimate before the run: about 45 JVM starts and 7 `javac` runs, 1 to 2 minutes; no smoke stage was needed beyond the run itself, because every case is independent and prints its own exit code.

## Outputs (`out/`)

| File | Result |
|---|---|
| `00-java-version.txt` | `Temurin-25.0.5.1+2` |
| `b1-build-unnamed.txt` | 11 `javac` warnings: `Unsafe is internal proprietary API …` and `[removal] allocateMemory(long) in Unsafe has been deprecated and marked for removal` |
| `r01-string-default.txt` | `canAccess` false, `trySetAccessible` false, `setAccessible(true)`: `InaccessibleObjectException: Unable to make field private final byte[] java.lang.String.value accessible: module java.base does not "opens java.lang" to unnamed module @2b2fa4f7` |
| `r02-uncaught-default.txt` | the same exception uncaught: stack trace, exit 1 |
| `r03-string-add-opens.txt` | `--add-opens java.base/java.lang=ALL-UNNAMED`: `trySetAccessible` true, `value.length=5` |
| `r04-string-add-exports.txt` | `--add-exports java.base/java.lang=ALL-UNNAMED`: unchanged from r01 |
| `r05-uncaught-add-opens.txt` | r02 with `--add-opens`: exit 0 |
| `r06-internal-default.txt` | `Class.forName("jdk.internal.misc.VM")` works; `getMethod("isBooted").invoke`: `IllegalAccessException … does not export jdk.internal.misc to unnamed module`; `setAccessible(true)` on that public method: `InaccessibleObjectException … does not "exports jdk.internal.misc"` |
| `r07-internal-add-exports.txt`, `r08-internal-add-opens.txt` | both: `isBooted()` returns `true` |
| `r09-direct-javac-default.txt` | `error: package jdk.internal.misc is not visible`, exit 1 |
| `r10-direct-javac-add-exports.txt` | compiles, exit 0 |
| `r11-direct-run-default.txt` | `java.lang.IllegalAccessError: class DirectInternal (in unnamed module @0x2b2fa4f7) cannot access class jdk.internal.misc.VM …`, exit 1 |
| `r12-direct-run-add-exports.txt` | `isBooted() = true` |
| `r13-own-classes.txt` | own private field read; final instance field set (reflection reads 42, the inlined field access reads 1); static final and record fields: `IllegalAccessException: Can not set …`; no warning printed |
| `r14-lookup-default.txt` | `privateLookupIn(ReflectLab)` works; `privateLookupIn(String)`: `IllegalAccessException: module java.base does not open java.lang to unnamed module @2b2fa4f7` |
| `r15-lookup-add-opens.txt` | `privateLookupIn(String)` works with `--add-opens`; plain `lookup().findVarHandle` still `member is private` |
| `r16-illegal-access-permit.txt` | `OpenJDK 64-Bit Server VM warning: Ignoring option --illegal-access=permit; support was removed in 17.0`, then r01's exception |
| `r17-add-opens-unknown-module.txt` | `WARNING: Unknown module: java.bse specified to --add-opens`, then r01's exception |
| `r18-add-opens-unknown-package.txt` | `WARNING: package java.lan not in java.base`, then r01's exception |
| `r19-jdk-java-options.txt` | `NOTE: Picked up JDK_JAVA_OPTIONS: --add-opens java.base/java.lang=ALL-UNNAMED`, access works |
| `b2-build-jar.txt` | the jar's manifest, with `Add-Opens: java.base/java.lang` |
| `r20-manifest-java-jar.txt` | `java -jar app.jar`: access works |
| `r21-manifest-class-path.txt` | `java -cp app.jar ReflectLab`: r01's exception (attribute ignored) |
| `r22-final-option-illegal.txt`, `r23-final-option-enable.txt` | `Unrecognized option: --illegal-final-field-mutation=warn` / `--enable-final-field-mutation=ALL-UNNAMED`, exit 1 |
| `j1-jdeps-internals.txt` | lists `DirectInternal -> jdk.internal.misc.VM` and `ReflectLab -> sun.misc.Unsafe`; not the string-based reflection on `String.value` or `jdk.internal.misc.VM` |
| `u01-unsafe-ref.txt` | `Unsafe.theUnsafe` via `setAccessible` with no flag; `addressSize()` = 8; no warning |
| `u02-unsafe-alloc-default.txt` | four `WARNING:` lines once, then both `allocateMemory` calls work |
| `u03-unsafe-offset-default.txt` | the same four lines for `objectFieldOffset`, offset 16 |
| `u04-unsafe-alloc-allow.txt` | no warning |
| `u05-unsafe-alloc-debug.txt` | a `WARNING:` line and stack trace for every `allocateMemory` and `freeMemory` call |
| `u06-unsafe-alloc-deny.txt` | `java.lang.UnsupportedOperationException: allocateMemory` on both calls |
| `b3-build-module-*.txt` | the four `lab.lib` declarations; `opens … to lab.app` compiles with `warning: [module] module not found: lab.app` |
| `m1-closed.txt` | public method: `IllegalAccessException … does not export`; private field: `InaccessibleObjectException … module lab.lib does not "opens lab.lib.internal" to module lab.app`; `privateLookupIn`: `… does not open …` |
| `m2-exports.txt` | public method works; private field and `privateLookupIn` fail as in m1 |
| `m3-opens-to-app.txt`, `m4-open-module.txt` | everything on `lab.lib` works; `String.value` still fails for module `lab.app` |
| `m5-closed-add-opens-app.txt` | `--add-opens lab.lib/lab.lib.internal=lab.app`: as m3 |
| `m6-closed-add-opens-unnamed.txt` | `--add-opens lab.lib/lab.lib.internal=ALL-UNNAMED`: as m1 (the caller is a named module) |
| `m7-closed-add-exports-app.txt` | `--add-exports … =lab.app`: as m2 |
| `m8-java-lang-to-app.txt` | `--add-opens java.base/java.lang=lab.app`: `String.value` works from `lab.app` |

The `@2b2fa4f7`-style suffix is the identity hash of the unnamed module object; it changes between runs.
