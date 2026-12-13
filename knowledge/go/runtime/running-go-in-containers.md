---
schema: knowledge-doc/v1
type: how-to
topic: go/runtime
status: verified
applies-to: ["Go 1.27.4 (container-aware GOMAXPROCS: Go ≥ 1.25 with a `go 1.25` or later line in go.mod; GOMEMLIMIT: Go ≥ 1.19)", "Docker Engine 29.9.2 (Docker Desktop, WSL 2 kernel, cgroup v2, linux/amd64)", "images built FROM golang:1.27.4 and FROM scratch (2026-12-12), and FROM gcr.io/distroless/static-debian13 :latest, :nonroot, :debug and :debug-nonroot, linux/amd64, digests as pulled on 2026-12-13"]
last-verified: 2026-12-13
last-updated: 2026-12-13
tags: [go, golang, docker, containers, scratch, distroless, multi-stage, cgroups, gomaxprocs, gomemlimit, gogc, oom, sigterm, graceful-shutdown, healthcheck, non-root, tzdata, ca-certificates, busybox, debugging]
ranked-sources: true
---

# Run a Go service in a container: image, limits and shutdown

## Summary
**TL;DR:** Build a static binary (`CGO_ENABLED=0`) in a `golang` builder stage and copy it onto `scratch` (or a distroless `static` image); on `scratch`, add the CA bundle, embedded time-zone data and a numeric non-root user yourself, because it has none of them; distroless `static:nonroot` already ships all three (about 5.7 MB more in the lab). Start the binary with an exec-form `ENTRYPOINT` so it is PID 1 and receives `SIGTERM`, turn the signal into readiness 503 plus `http.Server.Shutdown`, and probe health with the binary itself. Leave `GOMAXPROCS` unset (Go ≥ 1.25 follows the CPU limit, and follows `docker update`), but set `GOMEMLIMIT` to about 90% of the memory limit: the runtime does not read the container's memory limit, and without `GOMEMLIMIT` a heap that fits the limit was killed by the kernel.
**Use this when:** you write a Dockerfile for a Go service, choose between `scratch` and distroless, set CPU and memory limits for a Go container, or debug a container that ignores `docker stop`, gets OOM-killed (out-of-memory) or cannot load time zones or TLS roots.
**Not this doc:** how `GOMAXPROCS` is computed and the scheduler → `go/runtime/scheduler-and-goroutine-stacks.md`; the `GOGC`/`GOMEMLIMIT` pacer and its measurements → `go/runtime/memory-allocation-and-gc.md`; readiness, liveness and shutdown order as rules → `go/best-practices/services-and-operations.md` (`GB-O6`, `GB-O7`, `GB-O10`); when `CGO_ENABLED=0`, `netgo` and `osusergo` matter → `go/best-practices/tooling-and-ci.md` (`GB-L9`); signals and `NotifyContext` → `go/standard-library/command-line-programs.md`; PID 1 and signal delivery in the kernel → `linux/processes/signals.md`; cgroup files → `linux/containers/cgroups-v2.md`; probes and termination in Kubernetes → `kubernetes/workloads/pod-lifecycle-and-probes.md`; CPU throttling and OOM kills → `kubernetes/cpu-limits-and-throttling.md`, `kubernetes/memory-limits-and-oom-kill.md`.

## Goal & prerequisites
**End state:** an image of about 10 MB (megabytes) that runs as UID 65532, loads time zones and TLS roots, uses as many Ps as the CPU limit allows, keeps its heap under the memory limit, reports healthy, and on `docker stop` finishes in-flight requests and exits 0.

**Analogy:** shipping a meal in a lunchbox instead of the whole kitchen. The builder stage is the kitchen (compiler, libraries, 1.3 GB); the final image is the lunchbox, and anything not packed (a map of time zones, a list of trusted certificate authorities, a name tag for the user) is simply not there.

**Artifact:** the lab's Dockerfile with its comments removed, the builder and its two `scratch` final stages (`research/go/go-ecosystem-2026-12-12/containerlab/Dockerfile`; its four distroless stages are shown under "`scratch` versus distroless `static`" and "The `:debug` tags" below):
```dockerfile
FROM golang:1.27.4 AS build
WORKDIR /src
COPY go.mod ./
COPY *.go ./
ENV CGO_ENABLED=0
RUN go build -trimpath -ldflags="-s -w" -o /out/app . \
 && go build -trimpath -ldflags="-s -w" -tags timetzdata -o /out/app-tz . \
 && ls -l /out
RUN echo 'nonroot:x:65532:65532:nonroot:/home/nonroot:/sbin/nologin' > /out/passwd \
 && echo 'nonroot:x:65532:' > /out/group

FROM scratch AS minimal
COPY --from=build /out/app /app
ENTRYPOINT ["/app"]
CMD ["serve"]

FROM scratch AS hardened
COPY --from=build /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY --from=build /out/passwd /etc/passwd
COPY --from=build /out/group /etc/group
COPY --from=build /out/app-tz /app
USER 65532:65532
EXPOSE 8080
HEALTHCHECK --interval=2s --timeout=1s --start-period=1s --retries=2 CMD ["/app", "health"]
ENTRYPOINT ["/app"]
CMD ["serve"]
```

**Needs:** Docker with BuildKit; the `golang:1.27.4` image already pulled (`go/lab-setup.md`); a service whose `go.mod` says `go 1.25` or later. The builds below ran with `--pull=false --network none`, because `scratch` is not an image to download; the distroless stages need their base images pulled once beforehand (`docker pull gcr.io/distroless/static-debian13:latest` and `…:nonroot`, plus `…:debug` and `…:debug-nonroot` for the two debug stages); the Dockerfile pins the digests pulled on 2026-12-13, so after a tag moves, update the digest or pull by digest.

## Steps
1. **Build in one stage, ship from another.** Several `FROM` lines make a multi-stage build; `AS <name>` names a stage, `COPY --from=<name>` copies a file out of it, and `--target` picks which stage to build ✅[^multistage]. Only what you copy reaches the final image ✅[^multistage]. Lab: `golang:1.27.4` is 1,301,271,807 bytes, the `minimal` image 9,198,985 bytes and the `hardened` image 10,102,184 bytes ✅[^lab].
   ```console
   $ docker build --pull=false --network none --target hardened -t golab-hardened:2026-12-12 containerlab
   ```
2. **Make the binary static.** With `CGO_ENABLED=0` the binary has no libc to look for: `ldd` printed `not a dynamic executable` and `go version -m` recorded `CGO_ENABLED=0`; with `-trimpath -ldflags="-s -w"` it was 6,418,592 bytes ✅[^lab]. A service that needs cgo cannot use `scratch`; see `GB-L9` for the `netgo`/`osusergo` middle ground.
3. **Add the CA bundle.** On Linux, `crypto/x509` loads system roots from the first file it finds in a fixed list that starts with `/etc/ssl/certs/ca-certificates.crt` ✅[^x509-src], and `SSL_CERT_FILE` / `SSL_CERT_DIR` override those locations ✅[^x509-pkg]. Copy the Debian bundle from the builder to that path. Lab: in `minimal`, `x509.SystemCertPool()` returned an empty pool; in `hardened`, the copied file held 148 certificates and the pool was not empty ✅[^lab].
4. **Embed the time-zone database.** `time.LoadLocation` searches `ZONEINFO`, then the system location on Unix, then `$GOROOT/lib/time/zoneinfo.zip`, and last the `time/tzdata` package if it is linked in ✅[^time-pkg]; `scratch` has none of the first three. Build with `-tags timetzdata` (or `import _ "time/tzdata"` in `main`), which adds about 450 KB ✅[^tzdata]. Lab: the binary grew from 6,418,592 to 6,828,192 bytes (+409,600); `minimal` failed with `unknown time zone America/New_York`, `hardened` printed `2026-12-12 12:00 UTC = 07:00 EST` ✅[^lab].
5. **Run as a numeric non-root user, with a passwd entry.** `USER` takes `<UID>[:<GID>]` ✅[^dockerfile]. The pure-Go `os/user` (used without cgo) reads `/etc/passwd` and `/etc/group` ✅[^user-pkg], so copy one-line files for the user. Lab: without them, `user.Current()` failed with `user: Current requires cgo or $USER set in environment`; with them it returned `username=nonroot home=/home/nonroot` and the process ran as `uid=65532 gid=65532` ✅[^lab].
6. **Start the binary with the exec form.** The shell form of `ENTRYPOINT` runs under `/bin/sh -c`, which does not pass signals, so the program is not PID 1 and does not receive `SIGTERM` ✅[^dockerfile]. `scratch` has no shell anyway; keep `ENTRYPOINT ["/app"]`. In a base image with a shell, a wrapper script must end with `exec`. Lab: `sh -c '/app serve; echo exited'` left the shell as PID 1 and the Go program as PID 6; `docker stop -t 3` returned after 3,979 ms with exit code 137; `sh -c 'exec /app serve'` made the binary PID 1 and stopped in 896 ms with exit code 0 ✅[^lab]. `docker run --init` is the other fix: it runs an init that forwards signals and reaps processes ✅[^run].
7. **Turn `SIGTERM` into a drain.** `docker stop` sends `SIGTERM`, then `SIGKILL` after a grace period, 10 seconds by default for Linux containers ✅[^stop]. Catch the signal with `signal.NotifyContext`, whose context is done when a listed signal arrives ✅[^signal]; flip readiness to 503, wait a short grace period so load balancers stop sending traffic, then call `srv.Shutdown(ctx)`, which closes the listeners, then idle connections, then waits for active ones, while `ListenAndServe` returns `ErrServerClosed` at once ✅[^http-pkg]. Condensed from the lab's `serve` function (`containerlab/main.go`):
   ```go
   ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGTERM, os.Interrupt)
   defer stop()
   go func() { errc <- srv.ListenAndServe() }()
   ready.Store(true)
   <-ctx.Done()
   stop()                     // a second SIGTERM now kills the process
   ready.Store(false)         // /readyz answers 503
   time.Sleep(grace)          // let the load balancer notice
   sctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
   defer cancel()
   err := srv.Shutdown(sctx)  // ListenAndServe returns http.ErrServerClosed as soon as this starts
   ```
   Lab timeline (process clock, `SHUTDOWN_GRACE=300ms`): 1,810 ms a 2 s request starts; 2,911 ms `signal received: terminated signal received`; 3,212 ms `calling Shutdown`; 3,811 ms the request finishes; 4,244 ms `Shutdown returned: <nil>; ListenAndServe returned: http: Server closed`; the client got HTTP 200 after 2.01 s, `docker stop` returned after 2,455 ms and the exit code was 0 ✅[^lab]. Keep the grace period plus the longest request well under the stop timeout (Kubernetes uses `terminationGracePeriodSeconds`, see `kubernetes/workloads/pod-lifecycle-and-probes.md`).
8. **Probe health with the binary itself.** `scratch` has no `curl`, so give the binary a `health` mode that calls `/readyz` and exits 0 or 1, and use the exec form `HEALTHCHECK … CMD ["/app", "health"]`; Docker reads exit code 0 as healthy and 1 as unhealthy, and its defaults are a 30 s interval, a 30 s timeout and 3 retries ✅[^dockerfile]. Lab: the `hardened` container reported `healthy` before the stop ✅[^lab].
9. **Leave `GOMAXPROCS` to the runtime.** How the default follows the cgroup CPU limit (rounding up, the minimum of 2, the `GOMAXPROCS` and `GODEBUG` overrides, the `go 1.24` line) is measured in `go/runtime/scheduler-and-goroutine-stacks.md`; this lab's hardened image on 12 CPUs gave the same picture (`--cpus` none → 12, `0.5` → 2, `1` → 2, `3.5` → 4; `--cpus=2` with `GOMAXPROCS=6` → 6, with `GODEBUG=containermaxprocs=0` → 12) ✅[^lab]. New here: the runtime also updates `GOMAXPROCS` when the limit changes ✅[^go125], up to once per second, and setting `GOMAXPROCS` yourself turns updates off ✅[^runtime]. A running container started with `--cpus=4` (GOMAXPROCS 4) went to 2 after `docker update --cpus=1` and to 3 after `docker update --cpus=2.5`, each within one second; with `-e GOMAXPROCS=3` it stayed 3 through both updates ✅[^lab].
10. **Set `GOMEMLIMIT` from the memory limit.** The runtime does not read the cgroup memory limit: under `--memory=256m`, `memory.max` was `268435456` while `debug.SetMemoryLimit(-1)` still returned `MaxInt64` ✅[^lab]; the initial limit is `math.MaxInt64` unless `GOMEMLIMIT` is set ✅[^debug-pkg]. The GC guide names containers with a fixed amount of memory as the use case and advises 5–10% headroom for memory the runtime does not see ✅[^gc-guide], so set `GOMEMLIMIT` to about 90% of the limit (`GB-O10`). Disable swap in tests with `--memory-swap` equal to `--memory` ✅[^resources], or the container may swap instead of being killed. Lab: a program holding 100 MiB live and allocating 1,500 MiB of 1 MiB garbage buffers, under `--memory=192m --memory-swap=192m` ✅[^lab], as follows:

   | Settings | Exit | OOMKilled | GC cycles |
   |---|---|---|---|
   | defaults (`GOGC=100`, no limit) | 137 | true | — (killed) |
   | `GOMEMLIMIT=172MiB` | 0 | false | 35 |
   | `GOGC=off GOMEMLIMIT=172MiB` | 0 | false | 29 |
   | `GOGC=off`, no limit | 137 | true | — (killed) |
   | `GOMEMLIMIT=172MiB`, 180 MiB live | 137 | true | — (killed) |

   The last row is the limit of the technique: the memory limit is soft, and the program may keep allocating past it ✅[^gc-guide], so `GOMEMLIMIT` cannot save a live heap that does not fit. `GOGC=off` with a limit is not advised when the program shares its memory limit with other programs ✅[^gc-guide].

## Verify
| Check | Command | Expected (lab) |
|---|---|---|
| Image size | `docker image inspect --format '{{.Size}}' golab-hardened:2026-12-12` | about 10 MB: 10,102,184 bytes ✅[^lab] |
| Static binary | `ldd /out/app` in the build stage | `not a dynamic executable` ✅[^lab] |
| User | `docker image inspect --format '{{.Config.User}}' golab-hardened:2026-12-12` | `65532:65532` ✅[^lab] |
| Time zones, roots, user, CPU | `docker run --rm --network none --cpus=2 --memory=256m golab-hardened:2026-12-12 info` | `07:00 EST`, `x509.SystemCertPool: empty=false`, `uid=65532`, `GOMAXPROCS=2` ✅[^lab] |
| Memory | `docker run -d --network none --memory=192m --memory-swap=192m -e GOMEMLIMIT=172MiB golab-hardened:2026-12-12 mem 100 1500`, then `docker wait` | log line `memory limit=180355072 bytes (172.0 MiB)`, exit 0 ✅[^lab] |
| Distroless user | `docker run --rm --network none golab-distroless-nonroot:2026-12-13 info` | `uid=65532 gid=65532`, `username=nonroot home=/home/nonroot`, `07:00 EST`, `148 certificates` ✅[^lab] |
| Debug shell (debug image only) | `docker run --rm --network none --entrypoint sh golab-distroless-debug-nonroot:2026-12-13 -c 'echo hi; id'` | `hi`, `uid=65532(nonroot) gid=65532(nonroot)`, exit 0 ✅[^lab] |
| Health | `docker inspect --format '{{.State.Health.Status}}' <c>` | `healthy` ✅[^lab] |
| Shutdown | `docker stop <c>` during a slow request | the request gets 200, exit code 0, stop takes about the request's remaining time ✅[^lab] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `docker stop` always takes the full timeout, exit 137 | The program is not PID 1: a shell runs it and does not pass `SIGTERM` ✅[^dockerfile] ✅[^lab] | Exec-form `ENTRYPOINT`, `exec` in wrapper scripts, or `docker run --init` ✅[^run] |
| The process exits at once on `docker stop` and in-flight requests are cut off (exit 143 in the lab of `go/standard-library/command-line-programs.md`) | No handler: `SIGTERM` makes a Go program exit ✅[^signal] | Step 7 |
| `unknown time zone America/New_York` | `scratch` has no zoneinfo ✅[^lab] | `-tags timetzdata` or `import _ "time/tzdata"` ✅[^tzdata] |
| Outbound TLS cannot verify any public server | The system pool is empty in `scratch` ✅[^lab] | Copy `/etc/ssl/certs/ca-certificates.crt` from the builder ✅[^x509-src] |
| `user: Current requires cgo or $USER set in environment` | No `/etc/passwd` for the pure-Go `os/user` ✅[^lab] ✅[^user-pkg] | Copy a passwd and group line, or do not call `user.Current` |
| Container OOM-killed although the live heap is well below the limit | No `GOMEMLIMIT`: the runtime ignores `memory.max` and lets garbage grow to the `GOGC` target ✅[^lab] | `GOMEMLIMIT` ≈ 90% of the limit ✅[^gc-guide] |
| OOM-killed even with `GOMEMLIMIT` | Live heap near or above the limit ✅[^lab] | Raise the memory limit or shrink the live heap; a soft limit cannot help ✅[^gc-guide] |
| `GOMAXPROCS` does not change after `docker update --cpus` | `GOMAXPROCS` set in the environment or by code, which disables updates ✅[^runtime] ✅[^lab] | Remove the variable; use `runtime.SetDefaultGOMAXPROCS` to return to the default at run time ✅[^runtime] |
| Binding `:80` as non-root works here but fails elsewhere | This Docker set `ip_unprivileged_port_start` to `0` in the container ✅[^lab]; the kernel default is 1024 ✅[^ip-sysctl] | Listen on a port ≥ 1024 (8080) and map it |
| Need a shell to debug a `scratch` container | None exists | Build a debug image of the same binary on a distroless `:debug` tag, which adds a busybox shell ✅[^distroless] ✅[^lab] (see "The `:debug` tags" below); or `docker cp` the binary into a debug image |
| `docker run --entrypoint sh` on a distroless `static` image fails with `exec: "sh": executable file not found in $PATH`, exit 127 | `static` has no shell, in `:latest` and `:nonroot` alike ✅[^lab] | Use the `:debug` or `:debug-nonroot` tag for a busybox shell ✅[^distroless]; there `--entrypoint sh` printed `hi` with exit 0, while `/bin/sh` still failed with `no such file or directory`, exit 127 ✅[^lab] |
| `sh: nslookup: not found` (exit 127) in a distroless `:debug` image | BusyBox 1.37.0 there has `nslookup` compiled in but no link for it in `/busybox`, like `arch`, `tree` and `unshare` ✅[^lab] | Run it through the multi-call binary: `busybox nslookup <name>` ✅[^lab] |

### `scratch` versus distroless `static` (lab, 2026-12-13)
Distroless images hold only the application and its runtime dependencies, with no shell or package manager, are based on Debian 13, and the README's Go example uses `gcr.io/distroless/static-debian13`, which comes with `latest`, `nonroot`, `debug` and `debug-nonroot` tags ✅[^distroless]. Its documentation lists CA certificates, an `/etc/passwd` entry for root, a `/tmp` directory and tzdata in the `static` image ✅[^distroless-base]. The lab pulled `:latest` and `:nonroot` on 2026-12-13 (linux/amd64, digests `sha256:4c2cd1de…` and `sha256:8ce6dd87…`, full values in `out/distroless.txt`) and put the plain binary on each, with no `timetzdata` tag and no certificates or passwd file of its own ✅[^lab]. The `:nonroot` stage of the lab's Dockerfile (the `distroless` stage is the same `FROM …:latest@sha256:4c2cd1de…`):
```dockerfile
FROM gcr.io/distroless/static-debian13:nonroot@sha256:8ce6dd87e9823c5b48dcfb2c8604714ccb351ce59607327bcc4957448da279b5 AS distroless-nonroot
COPY --from=build /out/app /app
ENTRYPOINT ["/app"]
CMD ["serve"]
```

The run recorded in `out/distroless.txt` (one run per image), Docker Engine 29.9.2, 12 CPUs, no limits, `--network none`; the `scratch` rebuild on 2026-12-13 gave the same sizes as on 2026-12-12 (9,198,985 and 10,102,184 bytes):

| Measured | `hardened` (`scratch`, files copied in) | distroless `:latest` | distroless `:nonroot` |
|---|---|---|---|
| Final image size (`.Size`) | 10,102,184 bytes | 15,851,749 bytes; base 6,653,912 | 15,851,765 bytes; base 6,653,928 ✅[^lab] |
| Image config `User` | `65532:65532` | `0` | `65532`, `WorkingDir` `/home/nonroot` ✅[^lab] |
| `os.Getuid()`, `user.Current()` | `uid=65532`, `nonroot` | `uid=0`, `root`, home `/root` | `uid=65532`, `nonroot`, home `/home/nonroot` ✅[^lab] |
| `/etc/passwd` | one `nonroot` line | `root`, `nobody` (65534), `nonroot` (65532), identical in both tags | same ✅[^lab] |
| CA bundle | copied, 148 certificates | `/etc/ssl/certs/ca-certificates.crt`, 148 certificates, `SSL_CERT_FILE` set in `Env`, pool not empty | same ✅[^lab] |
| Time zones | embedded with `timetzdata` | 879 files under `/usr/share/zoneinfo`; `America/New_York` loaded without `timetzdata` | same ✅[^lab] |
| Shell | none | none: `--entrypoint sh` failed with `exec: "sh": executable file not found in $PATH`, `/bin/sh` and `/busybox/sh` with `no such file or directory`, exit 127; no files under `bin/`, `sbin/`, `usr/bin/`, `usr/sbin/` | same ✅[^lab] |

What follows from the table:
- **Size:** distroless cost 5,749,565 bytes more than the `scratch` image with the same three additions (15,851,749 − 10,102,184), even though its binary lacks the 409,600 bytes of embedded tzdata ✅[^lab].
- **User:** `:latest` runs as root; `:nonroot` runs as UID 65532 with a passwd entry and a private home (`drwx------`, owner 65532), and `/tmp` is `drwxrwxrwt` ✅[^lab]. The two tags had the same list of 1,402 file-system entries and the same `/etc/passwd` (file contents beyond that were not compared; the bases differ by 16 bytes in `.Size`), and their image configs differ in `User` and `WorkingDir`; `/etc/debian_version` read `13.8` and `PRETTY_NAME` `Distroless` ✅[^lab]. The documentation's "A /etc/passwd entry for a root user" undercounts what this digest ships.
- **Choice:** `static:nonroot` replaces steps 3 to 5 (CA bundle, time-zone data, non-root user with its passwd entry) and still has no shell; `scratch` plus copied files is smaller, and you choose every file in it.

### The `:debug` tags (lab, 2026-12-13)
The README says the `:debug` image set provides a busybox shell, shows `docker run --entrypoint=sh -ti` on a `:debug` image, and tells users of an image that already has a tag to use `debug-<existing tag>`, for example `debug-nonroot` ✅[^distroless]. The lab pulled `gcr.io/distroless/static-debian13:debug` and `:debug-nonroot` on 2026-12-13 (linux/amd64, digests `sha256:a97e59de…` and `sha256:3e7f48d7…`, full values in `out/distroless-debug.txt`), added two stages of the same form as `distroless-nonroot` above (`FROM …:debug@sha256:a97e59de… AS distroless-debug`, `FROM …:debug-nonroot@sha256:3e7f48d7… AS distroless-debug-nonroot`), built them with `--pull=false --network none` and ran `run-distroless-debug.sh` once, all runs with `--network none` ✅[^lab]:

| Measured | `:debug` | `:debug-nonroot` |
|---|---|---|
| Base image size (`.Size`) | 8,590,561 bytes, 1,936,649 more than `:latest` | 8,590,577 bytes, 1,936,649 more than `:nonroot` ✅[^lab] |
| Image with the lab binary | 17,788,318 bytes, 1,936,569 more than `golab-distroless` | 17,788,334 bytes ✅[^lab] |
| Image config `User` | `0` | `65532`, `WorkingDir` `/home/nonroot` ✅[^lab] |
| Base `Entrypoint`, `PATH` | `["/busybox/sh"]`; `PATH` ends in `:/busybox` | same ✅[^lab] |
| Default user of the binary (`info`) | `uid=0`, `root` | `uid=65532`, `nonroot` ✅[^lab] |
| `--entrypoint sh` / `/busybox/sh` / `/bin/sh` | `hi`, exit 0 / `hi`, exit 0 / `no such file or directory`, exit 127 | same, `id` printed `uid=65532(nonroot)` ✅[^lab] |

What the run showed beyond the table:
- **The shell:** `/busybox/sh` is a link to `/busybox/busybox`, `BusyBox v1.37.0`; `busybox --list` named 398 applets, and `/busybox` held 381 links to it ✅[^lab]. `wget`, `nc`, `ping`, `ps`, `top`, `netstat`, `ip`, `vi` and `less` were on `PATH`; `nslookup` was compiled in but not on `PATH`; `curl` and `strace` were absent ✅[^lab].
- **Contents:** `:debug-nonroot` held the 1,402 entries of `:nonroot` plus 383 under `busybox/` (1,785 in all), with the same `/etc/passwd`; nothing of `:nonroot` was missing ✅[^lab].
- **A debugging session:** with the service running (`docker run -d --network none golab-distroless-debug-nonroot:2026-12-13`), `docker exec <c> sh -c '…'` ran as `uid=65532(nonroot)`; `ps` showed `/app serve` as PID 1; `wget -q -O- -S` on `http://127.0.0.1:8080/readyz` printed `HTTP/1.1 200 OK`; `ls /etc/ssl/certs` printed `ca-certificates.crt`; `busybox nslookup example.com` failed with `Network unreachable`, as expected under `--network none` ✅[^lab].
- **Use:** this doc's advice, not the README's: build the `:debug` stage only to investigate, from the same binary, and ship the `:latest` or `:nonroot` stage. The shell and its applets (`wget`, `nc`, `httpd`, `telnetd` among them) are the tools a production image is meant to lack, and they add about 1.9 MB.

## Rollback
Remove the images and any stopped containers: `docker rmi golab-minimal:2026-12-12 golab-hardened:2026-12-12` (and the `golab-*:2026-12-13` images of the distroless and `:debug` runs, which their scripts remove themselves) and `docker container prune`; the builder image `golang:1.27.4` is left as it was. The pulled bases go with `docker rmi gcr.io/distroless/static-debian13:latest gcr.io/distroless/static-debian13:nonroot gcr.io/distroless/static-debian13:debug gcr.io/distroless/static-debian13:debug-nonroot`. Undo a run-time change with `docker update --cpus=<old>` or by removing `GOMEMLIMIT` from the deployment.

## Takeaways
- Ship Go services from `scratch` or distroless `static` only with `CGO_ENABLED=0`, the CA bundle, time-zone data and a numeric non-root user; on `scratch` add the last three yourself (`timetzdata`, `USER 65532`), on distroless pick the `:nonroot` tag, which brings them; check all four with one `info` run of the image. [rule-candidate]
- Use the exec form for `ENTRYPOINT`, or `exec` as the last line of a wrapper script, so the Go binary is PID 1 and gets `SIGTERM`. [rule-candidate]
- Set `GOMEMLIMIT` to about 90% of the container memory limit; the runtime does not derive it from the cgroup. [rule-candidate]
- Do not set `GOMAXPROCS` in containers of Go ≥ 1.25 modules: it disables the runtime's tracking of CPU-limit changes.

## Verification status
- Verified: 93 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-13

## References
- `go/lab-setup.md` — the Go 1.27.4 lab. This doc's runs: `research/go/go-ecosystem-2026-12-12/run-containers.sh` and its output `research/go/go-ecosystem-2026-12-12/out/containers.txt` (Docker Engine 29.9.2 on Docker Desktop, WSL 2 kernel, cgroup v2, 12 CPUs, linux/amd64, 2026-12-12); the distroless follow-up `research/go/go-ecosystem-2026-12-12/run-distroless.sh` and its output `out/distroless.txt` (same host, `gcr.io/distroless/static-debian13` `:latest` and `:nonroot` pulled and run on 2026-12-13); the `:debug` follow-up `research/go/go-ecosystem-2026-12-12/run-distroless-debug.sh` and its output `out/distroless-debug.txt` (same host, `:debug` and `:debug-nonroot` pulled and run on 2026-12-13). [^lab]
- [Multi-stage builds](https://docs.docker.com/build/building/multi-stage/) — Docker, living. Rank 1. Backs: Steps 1 (`FROM … AS`, `COPY --from`, `--target`, only copied files reach the final image). [^multistage]
- [Dockerfile reference](https://docs.docker.com/reference/dockerfile/) — Docker, living. Rank 1. Backs: Steps 5, 6, 8; Troubleshooting (shell-form `ENTRYPOINT` does not pass signals; `USER <UID>[:<GID>]`; `HEALTHCHECK` exit codes and defaults). [^dockerfile]
- [docker container stop](https://docs.docker.com/reference/cli/docker/container/stop/) — Docker, living. Rank 1. Backs: Step 7 (`SIGTERM`, then `SIGKILL` after 10 s for Linux containers). [^stop]
- [docker container run](https://docs.docker.com/reference/cli/docker/container/run/) — Docker, living. Rank 1. Backs: Step 6, Troubleshooting (`--init` forwards signals and reaps processes). [^run]
- [Resource constraints](https://docs.docker.com/engine/containers/resource_constraints/) — Docker, living. Rank 1. Backs: Step 10 (`--memory-swap` equal to `--memory` disables swap). [^resources]
- [Go 1.25 Release Notes](https://go.dev/doc/go1.25) — Go team, 2025. Rank 1. Backs: Step 9 (cgroup CPU limit counted; periodic updates). [^go125]
- [A Guide to the Go Garbage Collector](https://go.dev/doc/gc-guide) — Go team, living. Rank 1. Backs: Step 10, Troubleshooting (containers as the use case, 5–10% headroom, soft limit, `GOGC=off` caveat). [^gc-guide]
- [Package runtime: GOMAXPROCS](https://pkg.go.dev/runtime#GOMAXPROCS) — Go team, Go 1.27 (page showed go1.27.5 on 2026-12-12). Rank 1. Backs: Step 9, Troubleshooting (updates up to once per second, a custom value disables updates, `SetDefaultGOMAXPROCS`). [^runtime]
- [Package runtime/debug: SetMemoryLimit](https://pkg.go.dev/runtime/debug#SetMemoryLimit) — Go team, Go 1.27 (page showed go1.27.5). Rank 1. Backs: Step 10 (initial limit `math.MaxInt64` unless `GOMEMLIMIT` is set). [^debug-pkg]
- [crypto/x509/root_linux.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/crypto/x509/root_linux.go) — Go team, 2026. Rank 1. Backs: Step 3, Troubleshooting (`certFiles` list, first `/etc/ssl/certs/ca-certificates.crt`). [^x509-src]
- [Package crypto/x509: SystemCertPool](https://pkg.go.dev/crypto/x509#SystemCertPool) — Go team, Go 1.27 (page showed go1.27.5). Rank 1. Backs: Step 3 (`SSL_CERT_FILE`, `SSL_CERT_DIR`). [^x509-pkg]
- [Package time: LoadLocation](https://pkg.go.dev/time#LoadLocation) — Go team, Go 1.27 (page showed go1.27.5). Rank 1. Backs: Step 4 (search order). [^time-pkg]
- [Package time/tzdata](https://pkg.go.dev/time/tzdata) — Go team, Go 1.27 (page showed go1.27.5). Rank 1. Backs: Step 4, Troubleshooting (about 450 KB, `-tags timetzdata`). [^tzdata]
- [Package os/user](https://pkg.go.dev/os/user) — Go team, Go 1.27 (page showed go1.27.5). Rank 1. Backs: Step 5, Troubleshooting (pure Go reads `/etc/passwd` and `/etc/group`). [^user-pkg]
- [Package os/signal: NotifyContext](https://pkg.go.dev/os/signal#NotifyContext) — Go team, Go 1.27 (page showed go1.27.5). Rank 1. Backs: Step 7, Troubleshooting (`NotifyContext`; `SIGTERM` makes a Go program exit by default). [^signal]
- [Package net/http: Server.Shutdown](https://pkg.go.dev/net/http#Server.Shutdown) — Go team, Go 1.27 (page showed go1.27.5). Rank 1. Backs: Step 7 (listeners, then idle connections, then wait). [^http-pkg]
- [IP Sysctl](https://docs.kernel.org/networking/ip-sysctl.html) — Linux kernel documentation, living. Rank 1. Backs: Troubleshooting (`ip_unprivileged_port_start` default 1024). [^ip-sysctl]
- [Distroless Container Images (README)](https://github.com/GoogleContainerTools/distroless/blob/main/README.md) — GoogleContainerTools, living (read 2026-12-13). Rank 1. Backs: Troubleshooting, "`scratch` versus distroless `static`", "The `:debug` tags" (no shell or package manager, Debian 13, `static-debian13`, tags, `:debug` busybox shell, `--entrypoint=sh`, `debug-<existing tag>`). [^distroless]
- [Documentation for gcr.io/distroless/base and gcr.io/distroless/static](https://github.com/GoogleContainerTools/distroless/blob/main/base/README.md) — GoogleContainerTools, living (read 2026-12-13). Rank 1. Backs: Troubleshooting (`static` contents: CA certificates, root passwd entry, `/tmp`, tzdata). [^distroless-base]

## Related
- `go/runtime/scheduler-and-goroutine-stacks.md` — how `GOMAXPROCS` is chosen and what it controls.
- `go/runtime/memory-allocation-and-gc.md` — the `GOGC` target, `GOMEMLIMIT` and thrashing measured.
- `go/best-practices/services-and-operations.md` — `GB-O6` readiness/liveness, `GB-O7` shutdown order, `GB-O10` `GOMEMLIMIT`.
- `go/best-practices/tooling-and-ci.md` — `GB-L8` release flags, `GB-L9` static binaries.
- `go/standard-library/command-line-programs.md` — signals, exit codes and PID 1 for plain programs.
- `linux/processes/signals.md` — PID 1 signal rules in the kernel.
- `kubernetes/workloads/pod-lifecycle-and-probes.md` — probes, `preStop` and the termination grace period.
