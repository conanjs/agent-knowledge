---
schema: topic-index/v1
kind: topic
topic: java
last-updated: 2026-12-04
---

# Java for service engineers

Start with the [decision map](decision-map.md) to pick a question, or [run the lab](service-lab.md) to see the outputs first. Docs target Java 21 without preview features, except the upgrade docs and the lab-backed deep dives added on 2026-12-04 (HTTP client, logging, `jlink`, reflection, deserialization, TLS, start-up and footprint, GC), which ran on Temurin 25.0.5.1+2 and say so in their scope; all keep three kinds of evidence apart: what the specification promises, what HotSpot did in a measured run, and what PostgreSQL did. No framework, ORM or specific company system is assumed. To move a service to Java 25, follow the [upgrade checklist](upgrade-service-jdk-21-to-25.md) and look up options and changes in [JDK 25 launch options](jdk-25-launch-options.md) and [JDK 21 to 25 behaviour changes](jdk-21-to-25-behaviour-changes.md); the evidence behind all three is in [upgrading from JDK 21 to JDK 25](upgrading-21-to-25.md).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [decision-map.md](decision-map.md) | reference | Learning order and review questions, each with a counter-example to try, plus where to read further in the JLS, API and JDK docs. | verified |
| [values-and-errors.md](values-and-errors.md) | deep-dive | Shallow record immutability, mutable hash keys, `BigDecimal` scale, boxed identity, injected clocks, primary vs suppressed exceptions. | verified |
| [types-and-pipelines.md](types-and-pipelines.md) | deep-dive | Sealed types and exhaustive switch, bounded wildcards, `Optional` fallbacks, editing a list while iterating, file streams, UTF-16 length. | verified |
| [synchronization-and-virtual-threads.md](synchronization-and-virtual-threads.md) | deep-dive | Happens-before, a forced lost update, atomics, monitors and locks, one JVM vs many processes, virtual threads and load limits. | verified |
| [async-timeouts-and-cancellation.md](async-timeouts-and-cancellation.md) | deep-dive | `orTimeout` and `get(timeout)` stop waiting, not work; two kinds of `cancel(true)`; interrupt flag; `ExecutorService.close()`. | verified |
| [pagination-in-java.md](pagination-in-java.md) | deep-dive | Offset overflow, `skip` vs `subList` cost, keyset paging with `NavigableSet`, size+1, signed page tokens. | verified |
| [measuring-java-work.md](measuring-java-work.md) | deep-dive | Same result first, then work counts with JFR, then JMH timing including the case where building an index loses; GC and off-heap memory. | verified |
| [troubleshooting-leaks-and-hangs.md](troubleshooting-leaks-and-hangs.md) | how-to | Classify an `OutOfMemoryError` or hang, then histograms, JFR paths to GC roots, heap dumps, NMT and the direct-buffer limit, container OOM kills (exit 137, `OOMKilled`), deadlocks vs a starved pool, virtual-thread dumps. | verified |
| [jdbc-transactions-and-paging.md](jdbc-transactions-and-paging.md) | deep-dive | One connection per transaction, racing inserts, retry by SQLSTATE, microsecond keyset tokens, fetch-size cursors observed on the server. | verified |
| [service-lab.md](service-lab.md) | how-to | Run every Java and JDBC check on Java 21 and PostgreSQL 18 in throwaway containers, plus the JMH benchmark. | verified |
| [upgrading-21-to-25.md](upgrading-21-to-25.md) | deep-dive | Moving a service from JDK 21 to JDK 25, run side by side on Windows and in Linux containers: launch options that stop the JVM, the Security Manager and removed methods, new Unsafe, JNI and time-zone warnings, silent changes (executors, sockets, files, zones, locales, `jstat`, JFR), annotation processing, preview class files, CDS and AOT caches, `jlink`, and final 25 features. | verified |
| [upgrade-service-jdk-21-to-25.md](upgrade-service-jdk-21-to-25.md) | how-to | The JDK 21 to 25 move in seven steps: scan with the JDK 21 tools, remove the options that stop JDK 25, switch the runtime with `--release 21` class files, read the new warnings, re-test the silent changes, rebuild CDS archives, preview code and the AOT cache, switch the build JDK; with checks, troubleshooting by error message, and rollback. | verified |
| [jdk-25-launch-options.md](jdk-25-launch-options.md) | reference | What Temurin 21.0.13.1 and 25.0.5.1 do with 31 `java` option sets (stop, warn, ignore, new in 25, unchanged), plus the options and properties that switch one behaviour: Unsafe and native access, read-only files, time-zone mapping, CDS, AOT cache, compact headers, JFR. | verified |
| [jdk-21-to-25-behaviour-changes.md](jdk-21-to-25-behaviour-changes.md) | reference | Lookup tables of what changes on JDK 25 without an option: calls that throw, three new warnings, silent result changes, build changes, collectors and `jlink`, final 25 features, what stayed the same, Windows vs Linux, JDK 21 update backports, and one measured run of start-up time and heap. | verified |
| [deserialization-filters.md](deserialization-filters.md) | deep-dive | Deserialization filters on Temurin 25: pattern syntax and first match, why an allow-list needs `!*`, the four limits each tripped by a crafted stream, JVM-wide vs per-stream filters, filter factories and a composition pitfall, late calls, the `java.io.serialization` log. | verified |
| [configure-deserialization-filters.md](configure-deserialization-filters.md) | how-to | Set an allow-list with limits JVM-wide, per stream or through a filter factory, then prove it with a rejected stream and the log; troubleshooting by error message. | verified |
| [tls-trust-and-handshakes.md](tls-trust-and-handshakes.md) | deep-dive | TLS trust on Temurin 25: JDK 25 defaults (PKCS12, unlimited policy, disabled TLS 1.0/1.1, enabled protocols), a throwaway CA with `keytool`, nine `HttpClient` cases (unknown issuer, truststore password and path, disabled protocol, name not in SAN) and three `ssl:handshake` logs. | verified |
| [tls-and-crypto-defaults.md](tls-and-crypto-defaults.md) | how-to | Add a private CA to a service with a PKCS12 truststore, verify the negotiated protocol, and troubleshoot handshake failures by exception text. | verified |
| [startup-and-footprint.md](startup-and-footprint.md) | deep-dive | Start-up and heap in a Linux container on Temurin 25: launch to first HTTP response with CDS off, default CDS and an AOT cache (medians of 3), class-load sources per configuration, compact object headers measured with `jcmd GC.heap_info`, and AOT cache pitfalls. | verified |
| [add-aot-cache-to-a-service.md](add-aot-cache-to-a-service.md) | how-to | Train an AOT cache with the production command line, ship and open it, add compact object headers, verify with `-Xlog:aot`, class-load counts and `jcmd`, and fix class-path or module-option mismatches. | verified |
| [httpclient-timeouts.md](httpclient-timeouts.md) | deep-dive | `HttpClient` on Temurin 25: no timeout by default, `connectTimeout` bounds only new connections, the request `timeout` fired before the headers but not during a slow body, and the server kept working after the client gave up. | verified |
| [system-logger-and-jul.md](system-logger-and-jul.md) | deep-dive | Which backend `System.Logger` uses (JUL, a custom `LoggerFinder`, or a console logger in a `jlink` image without `java.logging`), level mapping, JUL configuration, lazy messages. | verified |
| [modules-and-jlink.md](modules-and-jlink.md) | deep-dive | `jdeps --print-module-deps` and `jlink` for one modular app: image size and module count, the boot-layer error for a missing module, the logging change, the `--compress` warning on 25. | verified |
| [reflection-and-strong-encapsulation.md](reflection-and-strong-encapsulation.md) | deep-dive | Reflection on Temurin 25: `setAccessible` into `java.*` failing with `InaccessibleObjectException` and fixed by `--add-opens` (command line, `JDK_JAVA_OPTIONS`, `Add-Opens` with `java -jar`), `--add-opens` vs `--add-exports`, `trySetAccessible`, final and record fields, named modules with `exports`/`opens`/`open module`, `privateLookupIn`, the `sun.misc.Unsafe` warning, and JDK 26's final-field warning. | verified |
| [reflection-access-errors.md](reflection-access-errors.md) | reference | Exact JDK 25 error and warning texts from reflection, `privateLookupIn`, compiled internal references and `Unsafe`, each with its cause and fix, and where an opening can be declared. | verified |
| [g1-vs-zgc-pauses.md](g1-vs-zgc-pauses.md) | deep-dive | What a GC pause is, G1 as the default and its soft `MaxGCPauseMillis` goal, generational-only ZGC on 25, how to read G1 and ZGC pause and safepoint lines in `-Xlog:gc*`, and a fixed-rate container lab: medians of 3 runs at 400 and 200 MB/s with a 1 GB heap, and at 400 MB/s with a 2 GiB heap where G1 is healthy (pauses, safepoints, hiccups, evacuation failures, Full GCs, CPU). | verified |
| [g1-vs-zgc.md](g1-vs-zgc.md) | concept | G1 or ZGC on JDK 25: how each collects, why G1 falls back to Full GCs, and the measured trade-off of sub-millisecond ZGC pauses against about 15% more CPU (18% against a healthy G1 with a 2 GiB heap). | verified |

## References
- [JDK 21 Documentation](https://docs.oracle.com/en/java/javase/21/) — Oracle, Java SE 21. Backs: version and scope.
- [JDK 25 Documentation](https://docs.oracle.com/en/java/javase/25/) — Oracle, Java SE 25. Backs: the target release of the upgrade doc.
- [pgJDBC Documentation](https://jdbc.postgresql.org/documentation/) — pgJDBC, living. Backs: the PostgreSQL driver used in the JDBC docs.

## Related
- [PostgreSQL field map](../postgresql/field-map.md)
- [Performance engineering](../performance/index.md)
- [Software design principles](../software-design/index.md)
