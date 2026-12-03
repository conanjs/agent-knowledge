# Sources (retrieved 2026-12-04)

Fetched with `curl` (HTTP 200 each); the pages themselves stay in the git-ignored `cache/src/`.

| Page | Backs |
|---|---|
| https://docs.oracle.com/en/java/javase/25/core/creating-pattern-based-filters.html | Pattern syntax: `;` separators, white space significant, limits evaluated first, `!` rejects, `*`, `.*`, `.**`, prefix `*`; an unmatched class is allowed unless `!*` ends the list; system property supersedes the Security property in `conf/security/java.security`; the four limits; patterns cannot see supertypes or interfaces and keep no state. |
| https://docs.oracle.com/en/java/javase/25/core/setting-filter-factory.html | A filter factory is a `BinaryOperator`; it can be set exactly once (method, system property or Security property). |
| https://docs.oracle.com/en/java/javase/25/core/logging-filter-actions.html | The `java.io.serialization` logger; `FINE` logs rejections, `FINEST` all results. |
| https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/io/ObjectInputFilter.Config.html | `createFilter` rules (first match left to right, `module/` prefix, arrays matched by element type, limits → REJECTED, no match → UNDECIDED, last value of a repeated limit wins); invalid property → `IllegalStateException` and no deserialization; `System.setProperty` does not set the filter; factory set once, only before any stream exists, must not return null once a filter is set; factory called at construction and at `setObjectInputFilter`. |
| https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/io/ObjectInputStream.html | `setObjectInputFilter` once, before the first read; REJECTED, null or a runtime exception → `InvalidClassException`, otherwise reading continues; Strings and primitives are not filtered; depth and reference counting; which calls the filter sees. |
| https://openjdk.org/jeps/415 | JDK 17 context-specific filters and the filter factory; why deserializing untrusted data is dangerous; `merge` and `rejectUndecidedClass` in the example factories. |
