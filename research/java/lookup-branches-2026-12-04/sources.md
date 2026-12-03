# Sources (retrieved 2026-12-04)

Fetched with `curl` (HTTP 200 each); the pages stay in the git-ignored `cache/src/`.

| Page | Backs |
|---|---|
| https://docs.oracle.com/en/java/javase/25/docs/api/java.net.http/java/net/http/HttpClient.Builder.html | `connectTimeout`: `HttpConnectTimeoutException` when a new connection is not established in time; no effect when a pooled connection is reused. |
| https://docs.oracle.com/en/java/javase/25/docs/api/java.net.http/java/net/http/HttpRequest.Builder.html | `timeout`: `HttpTimeoutException` if the response is not received in time; no timeout means blocking forever. |
| https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/System.LoggerFinder.html | The single system-wide `LoggerFinder`, found by `ServiceLoader` first; the default uses `java.util.logging` when `java.logging` is present, otherwise a simple logger that prints `INFO` and above to `System.err`; configuration belongs to the backend. |
| https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/System.Logger.Level.html | Level mapping: `TRACE`→`FINER`, `DEBUG`→`FINE`, `INFO`→`INFO`, `WARNING`→`WARNING`, `ERROR`→`SEVERE`. |
| https://docs.oracle.com/en/java/javase/25/docs/specs/man/jlink.html | `--add-modules` (root set empty by default), `--compress`, `--strip-debug`, `--no-header-files`, `--no-man-pages`, `--output`, `--bind-services`. |
| https://docs.oracle.com/en/java/javase/25/docs/specs/man/jdeps.html | `--print-module-deps`: a comma-separated list usable by `jlink --add-modules`. |
