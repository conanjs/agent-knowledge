# Lab: deserialization filters on Temurin 25 (T-117)

Run on 2026-12-04 (local, UTC+7; 2026-12-03 20:44 UTC) on Windows 11 Pro with Docker Desktop (Linux engine 29.9.2, linux/amd64).

## Download

| Name | Version | Size | Note |
|---|---|---|---|
| `eclipse-temurin:25-jdk` | Temurin 25.0.5.1+2, digest `sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` | 587,433,082 bytes on disk (`docker image inspect … .Size`) | Pulled once on 2026-12-04 and shared by the T-117, T-118, T-119 and T-65 labs. Nothing from Maven Central. |

## Files

- `src/com/example/DeserLab.java`: the program. `write` makes five streams; `read` uses the JVM-wide filter; `stream <pattern>` sets a per-stream filter built with `ObjectInputFilter.Config.createFilter` and prints each decision about a class and every `REJECTED` one; `late-filter` and `late-factory` call the setters too late. It also holds two filter factories, `MergeFactory` and `EagerFactory` (a pitfall).
- `src/com/other/Gadget.java`: a serializable class outside the allow-list whose `readObject` prints `SIDE EFFECT`, standing in for a gadget class.
- `logging.properties`: turns the `java.io.serialization` logger on at `FINE`.
- `run.sh`: compiles into `cache/` (git-ignored) and runs every case; one file per case in `out/`.
- `sources.md`: the pages read, with what each backs.

## Command

From this folder, in Git Bash:

```sh
MSYS_NO_PATHCONV=1 docker run --rm --name c3-deser -v "$(cygpath -w "$PWD"):/lab" eclipse-temurin:25-jdk sh /lab/run.sh
```

## Outputs (`out/`)

| File | Case | Result |
|---|---|---|
| `00-java-version.txt` | `java -version` | Temurin-25.0.5.1+2 |
| `02-write.txt` | stream sizes | order 89 B, gadget 87 B, array 400,027 B, deep 378 B, many 3,613 B |
| `03-nofilter.txt` | no filter | both read; `SIDE EFFECT: Gadget.readObject ran` |
| `04-jvm-allowlist.txt` | `-Djdk.serialFilter=com.example.*;!*` | order OK; gadget `InvalidClassException: filter status: REJECTED`, no side effect |
| `05-jvm-no-bang.txt` | `com.example.*` without `!*` | gadget read and its `readObject` ran: the filter was undecided |
| `06-stream-allowlist.txt` | per-stream `com.example.*;!*` | `filter -> REJECTED class=com.other.Gadget` |
| `07-maxarray.txt` | `maxarray=1000` on `int[100000]` | REJECTED at `arrayLength=100000`; `maxarray=100000` passes; `!*` does not reject `int[]` (UNDECIDED) |
| `08-maxdepth.txt` | `maxdepth=10` on a 50-node chain | REJECTED at `depth=11`; `maxdepth=60` passes |
| `09-maxrefs-maxbytes.txt` | `maxrefs=100`, `maxbytes=1000` on 200 records | REJECTED at `refs=102` and at `bytes=1003`; larger limits pass |
| `10-jvm-limits.txt` | JVM-wide `maxdepth=10;maxarray=1000` | deep chain REJECTED |
| `11-factory.txt` | `-Djdk.serialFilterFactory=…MergeFactory` with JVM-wide `maxdepth=10` and stream `com.example.*` | gadget REJECTED (undecided → rejected), deep chain REJECTED (JVM-wide limit kept), order OK |
| `11b-eager-factory.txt` | `EagerFactory` wraps the limits-only JVM-wide filter in `rejectUndecidedClass` | the allowed order is REJECTED too |
| `12-invalid-pattern.txt` | `-Djdk.serialFilter=maxdepth=abc` | `IllegalStateException: Invalid jdk.serialFilter`, exit 1 |
| `13-late-calls.txt` | setters called too late | `filter can not be set after an object has been read`; `Cannot replace filter factory` |
| `14-logging.txt` | logger at `FINE` | `FINE: ObjectInputFilter REJECTED: class com.other.Gadget, array length: -1, nRefs: 1, depth: 1, bytes: 66` |

`out/01-javac.txt` is empty: `javac` printed nothing. Build output (`cache/classes`) and the `.ser` streams (`cache/streams`) are not committed.
