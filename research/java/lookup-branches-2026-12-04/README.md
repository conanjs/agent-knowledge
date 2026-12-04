# Lab: three lookup-only Java branches on Temurin 25 (T-65)

Run on 2026-12-04 (local, UTC+7; 2026-12-03 21:02 UTC) on Windows 11 Pro with Docker Desktop (Linux engine 29.9.2, linux/amd64), in one container, `c3-lookup`, removed by `--rm`.

Branches covered: `java.net.http.HttpClient` timeouts; `System.Logger` and `java.util.logging` (JUL); modules and `jlink`. Not covered here: reflection limits and a G1 vs ZGC pause comparison.

## Download

| Name | Version | Size | Note |
|---|---|---|---|
| `eclipse-temurin:25-jdk` | Temurin 25.0.5.1+2, digest `sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` | 587,433,082 bytes on disk | The same pull as the T-117 lab. Nothing else downloaded. |

## Files

- `httpclient/HttpTimeouts.java`: `defaults`; `connect <host:port> <ms>` (connect timeout); `request <ms>` (request timeout while a local `HttpServer` handler works 3 s before sending headers); `slowbody <ms>` (headers at once, then 10 body bytes 300 ms apart); `notimeout`. Each line is stamped `t=<ms since JVM start>`.
- `logging/LogLab.java`: logs one message per `System.Logger.Level`, prints `isLoggable`, and counts calls of a `Supplier` message at `DEBUG`. `logging/fine.properties`: JUL config with `lab.orders.level = FINE` and a format that prints the JUL level name. `logging/LabLoggerFinder.java` with `logging/finder/META-INF/services/java.lang.System$LoggerFinder`: a custom backend found by `ServiceLoader`.
- `jlink/src/lab.app/`: a module `lab.app` that `requires java.net.http`, gets a `System.Logger`, prints its class, logs at `INFO` and `DEBUG`, and prints the number of modules in the boot layer.
- `run.sh`: runs every case; one file per case in `out/`.

## Command

```sh
MSYS_NO_PATHCONV=1 docker run --rm --name c3-lookup -v "$(cygpath -w "$PWD"):/lab" eclipse-temurin:25-jdk sh /lab/run.sh
```

## Outputs (`out/`)

| File | Result |
|---|---|
| `h1-defaults.txt` | `connectTimeout() = Optional.empty`, request `timeout() = Optional.empty` |
| `h2-connect-timeout.txt` | `HttpConnectTimeoutException: HTTP connect timed out` after 552 ms (500 ms set), to `10.255.255.1:80` |
| `h3-request-timeout.txt` | `HttpTimeoutException: request timed out` after 521 ms; the server handler still finished and wrote its response at t=3306/3339 ms |
| `h4-slow-body.txt` | 1000 ms request timeout, body took 3 s: `status=200 body=xxxxxxxxxx after 3259 ms`, no timeout |
| `h5-no-timeout.txt` | no timeout: `status=200` after 3228 ms |
| `l1-default.txt` | logger `sun.util.logging.internal.LoggingProviderImpl$JULWrapper`; `TRACE` and `DEBUG` not loggable; `ERROR` printed as `SEVERE:`; the `DEBUG` supplier never ran |
| `l2-fine.txt` | with `lab.orders.level = FINE`: `DEBUG` → `JUL-LEVEL=FINE`, `ERROR` → `SEVERE`, `TRACE` still off; the supplier ran once |
| `l3-custom-finder.txt` | logger `LabLoggerFinder$1`; every level goes to `[lab-finder]` |
| `j1-build.txt` | `lab.app.jar`, 1,928 bytes |
| `j2-jdeps.txt` | `java.base,java.net.http` |
| `j3-jlink.txt` | `Warning: The 2 argument for --compress is deprecated and may be removed in a future release` |
| `j4-image.txt` | 3 modules; 43,724 KB against 258,108 KB for the JDK (`du -sk`); logger `jdk.internal.logger.SimpleConsoleLogger`; `INFO` printed, `DEBUG` not |
| `j5-full-jdk.txt` | the same app on the JDK: `JULWrapper`, 46 modules in the boot layer |
| `j6-jlink-base-only.txt` | `java.lang.module.FindException: Module java.net.http not found, required by lab.app`, exit 1 |
| `j7-image-plus-logging.txt` | `java.logging` added: `JULWrapper`, 4 modules, 43,808 KB |

Timings in `h*` come from one run each; they show which limit fired, not how precise it is.
