# Sources (retrieved 2026-12-04)

Fetched with `curl` (HTTP 200 each) and converted to text; the pages stay in the git-ignored `cache/src/`.

| Page | Backs |
|---|---|
| https://docs.oracle.com/en/java/javase/25/gctuning/ergonomics.html | Default selection: G1 on server-class machines (2 or more processors and 1792 MB or more), Serial otherwise; the maximum pause-time goal and `-XX:MaxGCPauseMillis` as a hint. |
| https://docs.oracle.com/en/java/javase/25/gctuning/available-collectors.html | G1 mostly concurrent, pause-time goal met with high probability; ZGC "max pause times under a millisecond, but at the cost of some throughput"; selection guidance. |
| https://docs.oracle.com/en/java/javase/25/gctuning/garbage-collector-implementation.html | Latency and pauses; reading `-Xlog:gc` and `-Xlog:gc*` lines (`GC(36) Pause Young (G1 Evacuation Pause) 391M->114M(508M) 13.075ms`, `gc,cpu`). |
| https://docs.oracle.com/en/java/javase/25/gctuning/garbage-first-g1-garbage-collector1.html | G1 is generational, incremental, parallel, mostly concurrent, stop-the-world and evacuating; Remark and Cleanup pauses; not a real-time collector; default `-XX:MaxGCPauseMillis=200`. |
| https://docs.oracle.com/en/java/javase/25/gctuning/garbage-first-garbage-collector-tuning.html | G1 tuning, pause-time goal. |
| https://docs.oracle.com/en/java/javase/25/gctuning/z-garbage-collector1.html | ZGC: pauses not longer than a millisecond, independent of heap size; generational as of JDK 24, `ZGenerational` removed; the main knob is the maximum heap size; `-Xms` = `-Xmx` and `-XX:+AlwaysPreTouch` for low latency; check huge-page settings when comparing collectors. (`z-garbage-collector.html` redirects to the JDK 26 documentation home and was not used.) |
| https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html | `-XX:MaxGCPauseMillis` (soft goal, 200 ms default for G1, other generational collectors no default goal); `-Xlog` syntax, decorators, `filecount=0`; `-Xlog:gc*` replaces `PrintGCDetails`. |
| https://openjdk.org/jeps/248 | JDK 9: G1 the default on 32- and 64-bit server configurations. |
| https://openjdk.org/jeps/523 | Page status "Closed / Delivered", Release 27: G1 the default in all environments (not in JDK 25). |
| https://openjdk.org/jeps/377 | JDK 15: ZGC a product feature. |
| https://openjdk.org/jeps/439 | JDK 21: Generational ZGC; pauses in microseconds vs G1's milliseconds to seconds; enough CPU and memory needed to reclaim faster than allocation. |
| https://openjdk.org/jeps/474 | JDK 23: generational mode the default for ZGC; `ZGenerational` deprecated. |
| https://openjdk.org/jeps/490 | JDK 24: the non-generational mode removed; `ZGenerational` obsolete. |
| https://openjdk.org/jeps/158 | Unified JVM logging (`-Xlog`). |
