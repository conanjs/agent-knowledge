# Go CSRF lab: http.CrossOriginProtection

Correctness checks for tracker item T-145 (`knowledge/go/standard-library/csrf-and-cross-origin-protection.md` and
`knowledge/go/standard-library/csrf-and-cross-origin-protection-deep-dive.md`). One program, `csrflab`, that sends
requests through `http.CrossOriginProtection` with `httptest` and prints the status code and body of each case. No
check measures time.

## Versions and machine

| Item | Value |
|---|---|
| Go | 1.27.4, official image `golang:1.27.4`, index digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5` (`go version go1.27.4 linux/amd64`) |
| Module | `csrflab`, `go 1.27.4`, standard library only: no module downloads, so no `go.sum` is created |
| Machine | Windows 11 Pro 10.0.26300 x64, Docker 29.9.2 (linux/amd64 engine) |
| Run | 2026-12-04, `--network none` (the client case uses loopback only) |

## Downloads

| Name | Version | Size |
|---|---|---|
| `golang` image (Docker Hub, official) | `1.27.4`, digest above | 1,301,271,807 bytes unpacked (`docker image inspect … .Size`); pulled once on 2026-12-04 and shared by the other 2026-12-04 Go labs |

Module cache volume: `c2-gomodcache` (created for the 2026-12-04 Go labs; this lab needs no modules).

## How to run

From this folder, in Git Bash on Windows (PowerShell: drop `MSYS_NO_PATHCONV=1`):

```sh
MSYS_NO_PATHCONV=1 docker run --rm --name c2-csrf --network none -v "$PWD:/lab:ro" golang:1.27.4 sh /lab/run.sh > out/run.txt 2>&1
MSYS_NO_PATHCONV=1 docker run --rm --name c2-csrf-doc --network none golang:1.27.4 sh -c 'go doc -all net/http.CrossOriginProtection; echo; echo "== go doc net/http.ServeMux (patterns, precedence, redirects)"; go doc net/http.ServeMux' > godoc/crossoriginprotection.txt 2>&1
```

`run.sh` prints `go version` and selected `go env` values, copies the folder to `/tmp/work`, runs `go vet` and
`go run .`, builds and starts `server/`, sends six curl requests, then prints the full `go env`.

## Layout

| Path | What it holds |
|---|---|
| `main.go` | Groups A to F: `default` (17 cases: safe methods, each `Sec-Fetch-Site` value, `Origin` only, neither header), `Check` (3), `AddTrustedOrigin` arguments (5) and `trusted` requests (6), `bypass` patterns (10 requests, 2 panics), `deny` handler (4 lines), `zero` value (1), `client` (a real Go `http.Post` over loopback) |
| `server/main.go` | The how-to's setup (trusted `https://partner.example`, bypass `POST /hooks/{id}`) on `127.0.0.1:8080`, for the six curl requests in `run.sh` |
| `run.sh` | The exact commands run in the container |
| `out/run.txt` | Raw output: `go version`, `go env`, `go vet`, and every case line `<group> <case> <method> <target> hdr=[…] -> <status> "<body>"` |
| `godoc/crossoriginprotection.txt` | `go doc` of go1.27.4 for `CrossOriginProtection` and `ServeMux`: the same doc comments `pkg.go.dev` shows for go1.27.4 |

## Results in short

| Case | Status |
|---|---|
| `GET`, `HEAD`, `OPTIONS` with `Sec-Fetch-Site: cross-site` | 200 |
| `POST` with `Sec-Fetch-Site: same-origin` or `none` | 200 |
| `POST`, `PUT`, `DELETE`, `PATCH` with `Sec-Fetch-Site: same-site` or `cross-site` | 403 |
| `Sec-Fetch-Site: same-origin` plus a foreign `Origin` | 200 (the header `Sec-Fetch-Site` decides; `Origin` is not read) |
| `Origin` only: host equals `Host` (either scheme) | 200; other host, other port or `null`: 403 |
| Neither header (also a real Go client) | 200 |
| Trusted origin `https://partner.example` | exact match 200; `/` suffix, `http://` or another port: 403 |
| Bypass `/webhook/` | `/webhook/github` and `/webhook/` 200; `/webhook`, `/webhook/./x`, `/a/../webhook/x` 403 |
| `SetDenyHandler` | called for the 403 case (418 returned); `Check` did not call it; `SetDenyHandler(nil)` restores 403 |
