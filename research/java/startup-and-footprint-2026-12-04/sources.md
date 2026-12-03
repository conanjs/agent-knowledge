# Sources (retrieved 2026-12-04)

Fetched with `curl` (HTTP 200 each); the pages stay in the git-ignored `cache/src/`.

| Page | Backs |
|---|---|
| https://docs.oracle.com/en/java/javase/25/vm/class-data-sharing.html | The default CDS archive ships with the JDK and is on by default; `-Xshare:off` disables it; shared read-only metadata is mapped and shared between JVMs; `-Xshare:on` is for testing only. |
| https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html | `-XX:AOTMode` values (`auto`, `off`, `record`, `create`, `on`); `auto` falls back silently and is recommended for production; `on` exits when the cache cannot load and is a fail-fast debugging aid; `JDK_AOT_VM_OPTIONS`; `-XX:+UseCompactObjectHeaders` off by default, 4 bytes less per object on average. |
| https://openjdk.org/jeps/483 | AOT cache (JDK 24): classes read, parsed, loaded and linked ahead of time; training-run advice; same JDK, OS and architecture; jar-only, consistent class paths; garbage collector may differ; `AOTMode=on` renamed `required` in JDK 27; the 42% figures. |
| https://openjdk.org/jeps/514 | One-step `-XX:AOTCacheOutput` (JDK 25); the child process needs a heap as large as the training run's. |
| https://openjdk.org/jeps/515 | Method profiles stored in the AOT cache (JDK 25) to shorten warm-up; profiling continues in production. |
| https://openjdk.org/jeps/519 | Compact object headers become a product feature in JDK 25, not the default; SPECjbb2015 22% less heap. |
