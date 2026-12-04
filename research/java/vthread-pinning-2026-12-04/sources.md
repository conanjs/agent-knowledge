# Sources for the T-97 pinning-detection addition (retrieved 2026-12-04)

Fetched with `curl` on 2026-12-04 (HTTP 200 each; openjdk.org answered this time, unlike the 403 the 2026-12-01
review got) and read as text. Quotes are short excerpts.

1. **JEP 491: Synchronize Virtual Threads without Pinning** — https://openjdk.org/jeps/491 (Status Closed / Delivered,
   Release 24)
   - JFR: "we will retain it for other pinning situations"; a native method or the FFM API calling back into Java that
     blocks pins the virtual thread; "we will enhance the event itself to convey both the reason why the virtual thread
     is pinned and the identity of the carrier thread."
   - `jdk.tracePinnedThreads`: "We will therefore remove this system property; setting it on the command line will have
     no effect." It printed a stack trace when a virtual thread blocked inside a synchronized method, "though not when
     a virtual thread blocks to acquire a monitor or wait in Object.wait()".
   - Future Work: still pinning when loading a class while resolving a symbolic reference, "When blocking inside a
     class initializer", and when waiting for another thread to initialize a class.
2. **JEP 444: Virtual Threads** — https://openjdk.org/jeps/444
   - "Running with -Djdk.tracePinnedThreads=full prints a complete stack trace when a thread blocks while pinned,
     highlighting native frames and frames holding monitors. Running with -Djdk.tracePinnedThreads=short limits the
     output to just the problematic frames."
3. **Java SE 21 Core Libraries, Virtual Threads** — https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html
   - Pinned when the virtual thread "runs code inside a synchronized block or method" or "runs a native method or a
     foreign function".
   - `jdk.VirtualThreadPinned`: "This event is enabled by default with a threshold of 20 ms."
   - The same `-Djdk.tracePinnedThreads=full|short` description as JEP 444.
4. **Java SE 25 Core Libraries, Virtual Threads** — https://docs.oracle.com/en/java/javase/25/core/virtual-threads.html
   - "A virtual thread is pinned when it runs a native method or a foreign function". The JFR section keeps
     `jdk.VirtualThreadPinned`, "enabled by default with a threshold of 20 ms"; the page has no `jdk.tracePinnedThreads`.
