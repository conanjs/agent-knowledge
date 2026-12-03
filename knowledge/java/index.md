---
schema: topic-index/v1
kind: topic
topic: java
last-updated: 2026-12-03
---

# Java for service engineers

Start with the [decision map](decision-map.md) to pick a question, or [run the lab](service-lab.md) to see the outputs first. Docs target Java 21 without preview features and keep three kinds of evidence apart: what the specification promises, what HotSpot did in a measured run, and what PostgreSQL did. No framework, ORM or specific company system is assumed. To move a service to Java 25, read [upgrading from JDK 21 to JDK 25](upgrading-21-to-25.md).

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

## References
- [JDK 21 Documentation](https://docs.oracle.com/en/java/javase/21/) — Oracle, Java SE 21. Backs: version and scope.
- [JDK 25 Documentation](https://docs.oracle.com/en/java/javase/25/) — Oracle, Java SE 25. Backs: the target release of the upgrade doc.
- [pgJDBC Documentation](https://jdbc.postgresql.org/documentation/) — pgJDBC, living. Backs: the PostgreSQL driver used in the JDBC docs.

## Related
- [PostgreSQL field map](../postgresql/field-map.md)
- [Performance engineering](../performance/index.md)
- [Software design principles](../software-design/index.md)
