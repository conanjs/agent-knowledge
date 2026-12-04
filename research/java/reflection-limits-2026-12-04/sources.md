# Sources (retrieved 2026-12-04)

Fetched with `curl` (HTTP 200 each) and converted to text; the pages stay in the git-ignored `cache/src/`.

| Page | Backs |
|---|---|
| https://openjdk.org/jeps/403 | JDK 17: strong encapsulation of all JDK internals except critical APIs such as `sun.misc.Unsafe`; `--illegal-access` made obsolete (a warning, no effect); `sun.misc` and `sun.reflect` stay exported and open by `jdk.unsupported`; `--add-opens` and the `Add-Opens` manifest attribute still work. |
| https://openjdk.org/jeps/396 | JDK 16: strong encapsulation by default, `--illegal-access=permit` still available. |
| https://openjdk.org/jeps/261 | The module system, `--add-exports`, `--add-opens`, the `Add-Exports` / `Add-Opens` manifest attributes. |
| https://openjdk.org/jeps/260 | Encapsulate most internal APIs; critical internal APIs stay accessible in `jdk.unsupported`. |
| https://openjdk.org/jeps/471 | JDK 23: memory-access methods of `sun.misc.Unsafe` (including `objectFieldOffset`, `staticFieldOffset`) deprecated for removal; `--sun-misc-unsafe-memory-access={allow,warn,debug,deny}`, default `allow` in 23. |
| https://openjdk.org/jeps/498 | JDK 24: default `warn`, one warning per run, its four lines; `deny` default planned for JDK 26 or later. |
| https://openjdk.org/jeps/500 | Status Closed / Delivered, Release 26: warnings on final-field mutation by deep reflection; `--enable-final-field-mutation`, `--illegal-final-field-mutation={allow,warn,debug,deny}`; JDK 26 default `warn`; the JFR event `jdk.FinalFieldMutation`. |
| https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/reflect/AccessibleObject.html | `setAccessible` conditions (same module; public member in an exported package; package open to the caller's module; unnamed and open modules open to all); non-modifiable finals (static final, hidden class, record); `trySetAccessible` returns false instead of throwing. |
| https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/reflect/Field.html | `Field.set` on a final field: needs `setAccessible(true)`, non-static, not hidden, not record; "unpredictable effects" outside deserialization. |
| https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/invoke/MethodHandles.html | `privateLookupIn`: the caller lookup needs `MODULE` and `PRIVATE`; across modules M1 must read M2 and M2 must open the package to M1. |
| https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html | `--add-exports`, `--add-opens`, `--sun-misc-unsafe-memory-access` (default `warn`); `--illegal-access` listed under Obsolete Java Options; `JDK_JAVA_OPTIONS` and its stderr reminder. |
| https://docs.oracle.com/en/java/javase/25/docs/specs/man/javac.html | `javac --add-exports`. |
| https://docs.oracle.com/en/java/javase/25/docs/specs/jar/jar.html | `Add-Exports` / `Add-Opens` manifest attributes: values, `=ALL-UNNAMED` equivalence, ignored unless run with `java -jar`. |
| https://docs.oracle.com/javase/specs/jls/se25/html/jls-7.html | JLS §7.7: normal vs open modules, `exports` vs `opens`, reflective access granted by each. |
| https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/reflect/InaccessibleObjectException.html | The exception type. |
| https://docs.oracle.com/en/java/javase/25/migrate/migrating-jdk-8-later-jdk-releases.html | Migration guide context (strong encapsulation section). |
| https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Module.html | `Module` API (`isOpen`, `addOpens`). |
| https://openjdk.org/jeps/483 | JDK 24: an AOT cache run must not use `--add-exports`, `--add-opens` (and other module options); HotSpot warns and ignores the cache. |
