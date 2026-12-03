# Sockets, network clients and pickle lab, 2026-12-04 (tracker item T-86)

Probes behind `knowledge/python/standard-library/sockets-and-network-clients.md`, `knowledge/python/standard-library/pickle-serialization.md` and their deep dive `knowledge/python/standard-library/network-clients-and-pickle-deep-dive.md`. Behaviour only; nothing is timed. Every network check talks to a server the probe starts itself on `127.0.0.1` (TCP echo servers, `http.server`, TLS servers); no outside host is contacted, and every `urllib` opener is built with `ProxyHandler({})` so no proxy is used.

## Versions

| Interpreter | `-VV` | OpenSSL linked into `ssl` |
|---|---|---|
| pyenv-win 3.12.7, Windows 11 Pro 10.0.26300 x64 | `Python 3.12.7 (tags/v3.12.7:0b05ead, Oct  1 2024, 03:06:41) [MSC v.1941 64 bit (AMD64)]` | OpenSSL 3.0.15 3 Sep 2024 |
| pyenv-win 3.13.0, same machine | `Python 3.13.0 (tags/v3.13.0:60403a5, Oct  7 2024, 09:38:07) [MSC v.1941 64 bit (AMD64)]` | OpenSSL 3.0.15 3 Sep 2024 |
| WSL Ubuntu-24.04 system `python3` | `Python 3.12.3 (main, Jul 15 2026, 23:46:41) [GCC 13.3.0]` | OpenSSL 3.0.13 30 Jan 2024 |

The test certificates are made by Git for Windows' `openssl` (OpenSSL 3.5.9) at the start of each run, into `work/certs/`, which `.gitignore` keeps out of git (the private keys are throwaway, valid 2 days). Their extensions are printed to `out/certs-extensions-run<n>.txt`. CPython 3.14 and 3.15 are not on this machine; nothing was downloaded.

## Files

| File | What it is |
|---|---|
| `probe_net.py` | N00 to N30: sockets (N01 to N05), `urllib.request` and `http.client` against `http.server` (N10 to N16), `ssl` client checks against TLS servers (N20 to N30) |
| `probe_pickle.py` | P00 to P09: protocols, what pickles, shared references, `__getstate__`/`__setstate__`/`__reduce__`, a payload that runs code on load and a restricted unpickler, `copyreg`, protocol 5 out-of-band buffers, error messages, an object that holds a socket |
| `make_certs.sh` | Makes a test CA with `keyUsage`, a test CA without it (OpenSSL `req` defaults), and three `localhost` leaves (with and without Authority Key Identifier) |
| `run.sh` | `sh run.sh <n>`: makes the certificates, runs both probes on the two Windows interpreters and in WSL; strips CR so outputs are LF |
| `wsl_run.sh` | The WSL half (`MSYS_NO_PATHCONV=1 wsl -d Ubuntu-24.04 --cd <this folder> -- sh wsl_run.sh work/certs`) |
| `out/<platform>-<version>-run<n>.txt` | Raw outputs of two full runs; `out/run<n>-date.txt` holds each run's local time |

## Run 1 against run 2

Identical on every interpreter except N01 on Ubuntu, where the server needed 16 `recv()` calls in run 1 and 17 in run 2 for the same 1,000,000 bytes. The certificates are new each run, so their key identifiers differ in `certs-extensions-run<n>.txt`.

## Differences between interpreters

| Probe | 3.12.7 Windows | 3.13.0 Windows | 3.12.3 Ubuntu |
|---|---|---|---|
| N20 default context `minimum_version` | `TLSv1_2` | `TLSv1_2` | `MINIMUM_SUPPORTED` |
| N20 `VERIFY_X509_STRICT`, `VERIFY_X509_PARTIAL_CHAIN` in the default flags | no, no | yes, yes | no, no |
| N25 leaf without Authority Key Identifier | ok | `SSLCertVerificationError` 85 `Missing Authority Key Identifier` | ok |
| N29 CA without `keyUsage` | ok | `SSLCertVerificationError` 92 `CA cert does not include key usage extension` | ok |
| N10 `User-Agent` sent by `urllib` | `Python-urllib/3.12` | `Python-urllib/3.13` | `Python-urllib/3.12` |
| N02 error text of a non-blocking `recv()` | `[WinError 10035] ...` | same | `[Errno 11] Resource temporarily unavailable` |
| P02, P08 lambda error text | `Can't get local object ...` | same | `Can't pickle local object ...` |
