---
schema: knowledge-doc/v1
type: reference
topic: python/best-practices
status: verified
applies-to: ["CPython 3.15.2 (python3.15), macOS 26.1 arm64, lab of 2026-12-01", "python:3.15.2-slim container (Expat 2.9.0) for the XML rows, and its re-run of 2026-12-02 for the JSON depth and symbolic-link checks", "CPython 3.15.2 (python.org build) on Windows 11 Pro 10.0.26300 x64, 2026-12-02, for the Windows parts of PY-S6 to PY-S8, PY-S10, PY-S11, PY-S13 and PY-S15 to PY-S17, with a first run of PY-S6, PY-S10 and PY-S11 in CPython 3.12.7 that printed the same results", "CPython 3.15.2 default build in a Linux x86-64 container (Intel Core i7-10750H), quiet pass of 2026-12-02, for the PY-S3 timings", "CPython 3.15.2 python.org build natively on Windows 11 x64 (same laptop), quiet pass of 2026-12-03, for the PY-S3 timings", "Python 3.15 documentation, PEP 578 and PEP 706 as served on 2026-12-01; OWASP Password Storage Cheat Sheet for work factors"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [python, best-practices, security, secrets, hmac, password-hashing, scrypt, pbkdf2, pickle, eval, literal-eval, subprocess, shell-injection, tarfile, zipfile, path-traversal, xml, expat, tempfile, permissions, sql-injection, sqlite3, tls, ssl, format-string, dos, int-max-str-digits, safe-path, audit-hooks]
derived-from: [python/best-practices/python-best-practices-lab-deep-dive.md]
ranked-sources: true
---

# Python best practices: security

## Summary
**TL;DR:** Nineteen practices for code that handles secrets or untrusted input, each shown with a harmless local exploit or a documented default: tokens from `secrets`, password hashes from `scrypt` or `pbkdf2_hmac`, no `pickle`, `eval` or `literal_eval` on untrusted data, argument lists instead of `shell=True`, archive extraction with the `'data'` filter, paths checked after `resolve()`, a current Expat for XML (Extensible Markup Language), private temporary and secret files, SQL (Structured Query Language) placeholders, verified TLS (Transport Layer Security), no user-supplied `str.format` templates, size limits, the safe import path, audit hooks for monitoring, and secrets kept out of `repr`. In the lab an f-string SQL query returned every user while the placeholder query returned none, `shell=True` ran an injected `echo`, and Expat 2.9.0 stopped a 771-byte XML document that would expand to 3 gigabytes (GB) in under a second ✅[^lab] ✅[^lab-container].
**Use this when:** code handles passwords, tokens or keys; reads files, archives, XML, JSON (JavaScript Object Notation) or other data from outside; builds shell commands, SQL or file paths from input; or opens TLS connections.
**Not this doc:** cross-language token storage and revocation → `security/`; regular-expression denial of service → `python/standard-library/regular-expressions.md`; dependency pinning and hashes → `python/best-practices/modules-packaging-and-projects.md`; `random` versus `secrets` in one line → `python/standard-library/standard-library-tour.md`.

## Scope
Practices `PY-S1` to `PY-S19`, run in CPython 3.15.2 on the host on 2026-12-01, except the XML rows, which ran in the `python:3.15.2-slim` container because the host's `pyexpat` does not load; the password-hash timings come from 3 runs of a separate benchmark. Scripts and outputs are in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.8, and the timing lines of all three password-hash runs in §4.3 ✅[^lab] ✅[^lab-container]. Every exploit in the lab was harmless and stayed inside a temporary folder, except one 1-byte file that a Windows tar run in CPython 3.12.7 wrote into the current folder of drive `D:` (`PY-S7`), deleted after the run. The Windows behaviour of `shell=True`, batch files and file modes, and a Windows run of the whole security probe, ran on 2026-12-02 in CPython 3.15.2 (the python.org build) on Windows 11 x64; a first run of the shell and file-mode probe in CPython 3.12.7 printed the same results. The scripts and outputs are in the same deep dive, §4.8 ✅[^lab-windows]. A real TLS handshake was not run. Applies values are defined in that deep dive, §2.3: `always` (default choice) · `hot path` · `large data` · `startup` · `untrusted input` · `library code` · `min version` · `free-threaded` · `no gain`.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Trust boundary | The line where data from outside (users, files, the network) enters code that assumes it is well-formed | The door where a building's visitors are checked |
| Injection | Input that the program pastes into a command, query or template and that is then run as code | A form field reading "and also give me the keys", which the clerk reads out loud as an order |
| Key derivation function | A hash made deliberately slow and salted, so guessing passwords costs an attacker real time | A safe with a time lock: you can open it, but not a million times a second |
| Path traversal | A file name such as `../etc/passwd` that escapes the folder it was meant to stay in | A delivery address that says "the house next door" |
| Billion laughs | A tiny XML document whose nested entities expand to gigabytes | A letter that says "copy this page ten times", nine levels deep |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `PY-S1` | Tokens, session ids, reset codes or passwords from `random` | `secrets.token_urlsafe(32)`, `secrets.token_hex`, `secrets.choice` | always | `secrets` should be used in preference to `random`, which is for simulation ✅[^secrets]; with the same seed, `random` repeated the same "tokens" ✅[^lab] |
| `PY-S2` | `if token == expected:` or `if mac == computed:` | `hmac.compare_digest(token, expected)` | always | It avoids content-based short-circuiting, which leaks timing ✅[^hmac] |
| `PY-S3` | `sha256(password)` or `md5(password)` stored as the password hash | `hashlib.scrypt(pw, salt=os.urandom(16), n=2**17, r=8, p=1, maxmem=…)` or `pbkdf2_hmac("sha256", pw, salt, 600_000)`; store salt and parameters | always | The docs suggest hundreds of thousands of SHA-256 (Secure Hash Algorithm, 256-bit) iterations ✅[^hashlib]; OWASP (the Open Worldwide Application Security Project) gives 600,000 iterations for PBKDF2-HMAC-SHA256 (Password-Based Key Derivation Function 2 over a hash-based message authentication code) and N = 2^17, r = 8, p = 1 for scrypt ✅[^owasp-passwords]; medians of 0.36–0.39 µs for one SHA-256, 67–70 ms for PBKDF2 and 289–383 ms for scrypt over 3 lab runs ✅[^lab]; on an x86-64 laptop 0.76–0.81 µs, 294–306 ms and 348–374 ms ✅[^quiet-x86], natively on Windows 0.87–0.90 µs, 278–295 ms and 499–524 ms ✅[^quiet-win] |
| `PY-S4` | `pickle.loads`, `shelve`, `marshal` or a `multiprocessing` connection reading data from outside | Never unpickle untrusted data; exchange JSON or another data-only format, and sign data that must round-trip | untrusted input | Unpickling can run arbitrary code ✅[^pickle]; the docs list `shelve` and `Connection.recv()` as pickle-based ✅[^security]; the payload ran during `pickle.loads` ✅[^lab] |
| `PY-S5` | `eval(text)`, `exec(text)` or `ast.literal_eval(text)` on input | Parse with a data-format parser (`json`, `tomllib`, `csv`) plus a size limit | untrusted input | `literal_eval` runs no code but is not hardened, and its docs advise against untrusted data ✅[^ast]; it refused a function call that `eval` would have run ✅[^lab] |
| `PY-S6` | `subprocess.run(f"convert {name}", shell=True)`; `os.system(...)` | `subprocess.run(["convert", name], check=True)`; `shlex.quote()` only when a POSIX (Portable Operating System Interface, the Unix standard) shell is unavoidable | untrusted input | Without a shell, metacharacters pass through safely, except that Windows may run `.bat` and `.cmd` files through its shell anyway; with `shell=True` quoting is the application's job ✅[^subprocess]; `shlex.quote` is for Unix shells only ✅[^shlex]; the injected `echo INJECTED` ran only with `shell=True` ✅[^lab]; on Windows, `&` injected through `shell=True` and through `shlex.quote`, and a batch file given a list argument with its own double quotes ran the injected command ✅[^lab-windows] |
| `PY-S7` | `tar.extractall(dest)` or `zip.extractall(dest)` on uploaded or downloaded archives | Pass `filter="data"` (the default since 3.14); limit total size and file count; reject links | untrusted input | The `'data'` filter is the default since 3.14 ✅[^tarfile], added by PEP 706 ✅[^pep706]; `zipfile` strips `..` and leading slashes ✅[^zipfile]; `../escape.txt` and an outside link were refused, nothing was written outside ✅[^lab]; on Windows `..\` and `C:/` names were refused too, a name on another drive with no root (`D:rel-drive.txt`) stopped extraction with a plain `ValueError` instead of a `FilterError`, and `zipfile` stripped drive letters and UNC prefixes ✅[^lab-windows] |
| `PY-S8` | `open(os.path.join(base, user_path))`; `base / user_path` | `target = (base / user_path).resolve()`, then refuse unless `target.is_relative_to(base.resolve())` | untrusted input | An absolute segment discards everything before it ✅[^os-path]; `Path('/srv/files') / '/etc/passwd'` was `/etc/passwd`, and `is_relative_to` caught both escapes ✅[^lab]; on Windows `Path('C:/srv/files') / 'D:x'` was `D:x`, a UNC segment replaced the base, and only a check against the resolved base worked ✅[^lab-windows] |
| `PY-S9` | Parsing XML from users or partners | Use an interpreter whose Expat is at least 2.7.2 (check `pyexpat.EXPAT_VERSION`) and keep the parser's protection limits at their defaults | untrusted input | Older Expat may be vulnerable to billion-laughs and quadratic-blowup attacks ✅[^xml]; on Expat 2.9.0 the bomb failed with "limit on input amplification factor … breached", and an external entity was not fetched ✅[^lab-container] |
| `PY-S10` | `tempfile.mktemp()`; `/tmp/myapp.lock` built by hand | `tempfile.mkstemp`, `NamedTemporaryFile` or `TemporaryDirectory` | always | `mktemp` is deprecated because of races ✅[^tempfile]; `mkstemp` files are readable and writable only by their creator ✅[^tempfile]; the lab files were `-rw-------` and the folder `drwx------` ✅[^lab]; on Windows NTFS they showed `-rw-rw-rw-`, and only the access list inherited from their folder limited who could read them ✅[^lab-windows] |
| `PY-S11` | Keys or credentials written with `open(path, "w")` | `os.open(path, os.O_WRONLY \| os.O_CREAT \| os.O_EXCL, 0o600)`, then `os.fdopen(fd, "w")` | always | The mode passes through the umask ✅[^os]; `open()` produced `-rw-r--r--`, `os.open(…, 0o600)` produced `-rw-------` ✅[^lab]; on Windows only the read-only flag can be set ✅[^os], and `0o600` changed nothing ✅[^lab-windows] |
| `PY-S12` | `cur.execute(f"select … where name = '{name}'")` | Placeholders: `cur.execute("select … where name = ?", (name,))` | untrusted input | The `sqlite3` docs show the same injection ✅[^sqlite3]; the f-string query returned every user, the placeholder query none ✅[^lab] |
| `PY-S13` | `ssl._create_unverified_context()`; `verify=False`; `check_hostname = False` | `ssl.create_default_context()` and its defaults; add your private certificate authority (CA) with `load_verify_locations` | always | A client context requires a certificate and checks the host name ✅[^ssl]; the defaults were `CERT_REQUIRED`, `check_hostname: True`, minimum TLS 1.2 ✅[^lab], also on Windows with OpenSSL 3.5.9 ✅[^lab-windows] |
| `PY-S14` | `user_template.format(obj=…)` with a template from users or configuration | `string.Template(...).safe_substitute(...)` with plain values; never pass objects to an untrusted `str.format` template | untrusted input | Format fields may contain attribute access and indexing ✅[^string]; `"{event.__init__.__globals__[SECRET_KEY]}"` printed the secret ✅[^lab] |
| `PY-S15` | `int(text)`, `json.loads(body)` or a regex run on input of any size | Cap the input size first; keep `sys.set_int_max_str_digits` at its default | untrusted input | Integer conversion is limited to 4,300 digits by default ✅[^stdtypes]; 5,000 digits raised `ValueError`; JSON nested 1,000,000 deep raised `RecursionError` on the macOS host ✅[^lab], and 100,000 deep already did in the Linux container ✅[^rerun] and on Windows, where about 20,600 levels was the deepest that parsed ✅[^lab-windows] |
| `PY-S16` | `python tool.py` run in a folder others can write to; scripts next to user-writable files | Run with `-I` (isolated) or `-P` / `PYTHONSAFEPATH`; never name a module after a standard one | always | The docs recommend `-I`, or `-P` when `-I` cannot be used ✅[^security]; a `random.py` next to the script was imported without a flag and ignored with `-P` and `-I` ✅[^lab], on Windows too ✅[^lab-windows] |
| `PY-S17` | Auditing which files, processes or sockets a program opens | `sys.addaudithook` for monitoring and logging; never as a sandbox | always | PEP 578 states the hooks are not a sandbox ✅[^pep578]; the hook saw `open` and `subprocess.Popen` events ✅[^lab], the same on Windows ✅[^lab-windows] |
| `PY-S18` | Configuration objects with passwords printed, logged, or captured with a traceback's local variables | `field(repr=False)` on secret fields; a custom `__repr__` that masks them | always | Fields with `repr=False` are left out of the generated `__repr__` ✅[^dataclasses]; the lab's `DbConfig` printed without its password ✅[^lab] |
| `PY-S19` | Using a module without reading its security note | Check the documentation's Security Considerations list: `hashlib` `usedforsecurity`, `http.server` (not for production), `logging.config` `eval`, `random`, `shelve`, `zipfile` bombs and others | untrusted input | The list itself ✅[^security] |

## Lookup notes
### `PY-S1` `secrets`, not `random`
**Prefer:** `secrets.token_urlsafe(32)` (43 characters) · `secrets.token_hex(16)` (32 characters)
**Avoid:** `random.choice`, `random.getrandbits` or `uuid1` for anything an attacker must not guess
**Why:** `random` is a seeded simulation generator; with the same seed it repeated the same "tokens" in the lab ✅[^lab], and its docs send security uses to `secrets` ✅[^secrets].

### `PY-S2` Compare secrets in constant time
**Prefer:** `if not hmac.compare_digest(received_sig, expected_sig): reject()`
**Avoid:** `received_sig == expected_sig`
**Why:** the time an ordinary `==` takes can depend on where the two values first differ, so response times may reveal how much of a guess was right; `compare_digest` is designed to prevent such timing analysis by avoiding content-based short-circuiting ✅[^hmac]. Both arguments must be `str` (ASCII) or both bytes-like.

### `PY-S3` Slow, salted password hashes
**Prefer:** `hashlib.scrypt(password, salt=salt, n=2**17, r=8, p=1, maxmem=256 * 2**20)` with a 16-byte random salt per password; store algorithm, parameters and salt beside the hash
**Avoid:** `hashlib.sha256(password).hexdigest()`; one salt for all users
**Why:** a fast hash lets an attacker test billions of guesses; the docs suggest hundreds of thousands of PBKDF2 iterations of SHA-256 as of 2022 ✅[^hashlib], and OWASP gives 600,000 iterations for PBKDF2-HMAC-SHA256 and N = 2^17, r = 8, p = 1 for scrypt ✅[^owasp-passwords]. In the lab, over 3 runs of 7 rounds each, one salted SHA-256 took a median 0.36–0.39 microseconds (µs), PBKDF2 with 600,000 iterations 67–70 milliseconds (ms), and scrypt at N = 2^17 289–383 ms ✅[^lab]: 175,811–185,356 and 778,232–1,011,644 times the plain hash's cost per guess. On an x86-64 laptop (Intel Core i7-10750H, Linux container, quiet pass) the same benchmark gave 0.76–0.81 µs, 293.6–306.0 ms for PBKDF2 and 347.6–374.4 ms for scrypt, 361,186–392,391 and 427,653–467,470 times the plain hash ✅[^quiet-x86]; natively on Windows on that laptop 0.87–0.90 µs, 278.2–295.1 ms and 499.1–524.0 ms, 319,477–327,132 and 571,812–580,940 times ✅[^quiet-win]. The cost per guess depends on the CPU and the build: PBKDF2 took 4.2 to 4.6 times the M2's time on this laptop, and scrypt 1.3 to 1.5 times as long natively on Windows as in Linux on the same CPU, so time the chosen parameters on the hardware that will run them. scrypt with N = 2^17 and r = 8 needs more memory than the default `maxmem` allows (OpenSSL 1.1.0 defaults to 32 mebibytes (MiB) ✅[^hashlib]): in the lab the default raised `ValueError: [digital envelope routines] memory limit exceeded`, and `maxmem=256 * 2**20` worked ✅[^lab].

### `PY-S4` No `pickle` across a trust boundary
**Prefer:** `json.dumps(data)` / `json.loads(text)` for data that crosses a process, network or storage boundary; an HMAC over pickles that only your own services produce
**Avoid:** `pickle.loads(request.body)`, `shelve` files users can replace, `multiprocessing` listeners reachable by others
**Why:** `pickle.loads` calls whatever callable the data names; the lab's payload printed its message during loading ✅[^lab]. The docs warn never to unpickle untrusted data ✅[^pickle] and list `shelve` and `multiprocessing` `Connection.recv()` as pickle-based ✅[^security].

### `PY-S5` No `eval`, and `literal_eval` is not the safe version
**Prefer:** `json.loads(text)` after checking `len(text)`
**Avoid:** `eval(text)`; `ast.literal_eval(text)` on request bodies
**Why:** `eval` runs any expression ✅[^lab]. `literal_eval` runs no code, but its documentation says a small input can exhaust memory or the C stack and that calling it on untrusted data is not recommended ✅[^ast]. In the lab it refused a function call, and deep nesting stopped with `SyntaxError: too many nested parentheses` ✅[^lab].

### `PY-S6` Argument lists, not shell strings
**Prefer:** `subprocess.run(["cat", name], check=True, capture_output=True)`
**Avoid:** `subprocess.run(f"cat {name}", shell=True)` · `os.system(f"cat {name}")`
**Why:** without a shell, every character reaches the program as data; with `shell=True`, quoting is the application's responsibility ✅[^subprocess]. With `name = "report.txt; echo INJECTED"`, only the `shell=True` version printed `INJECTED`; the list and the `shlex.quote` versions looked for a file of that whole name ✅[^lab]. `shlex.quote` is designed for POSIX shells and is not reliable on Windows ✅[^shlex].
**Exceptions:** on Windows, a batch file (`.bat` or `.cmd`) may be launched through the system shell whatever arguments Python passes, so its arguments are parsed by shell rules with no escaping added by Python; for a batch file that must take untrusted arguments, the docs suggest `shell=True` so that Python escapes the special characters ✅[^subprocess]. On Windows 11 with CPython 3.15.2, as in a first run with 3.12.7, a batch file received `x & echo INJECTED` safely as one quoted argument, but `"x & echo INJECTED"`, which carries its own double quotes, broke out of the quoting, and `cmd.exe` ran `echo INJECTED\""` ✅[^lab-windows].
**Windows shell:** with `shell=True` Windows runs `COMSPEC`, normally `cmd.exe` ✅[^subprocess]. There `;` is not a command separator and `&` is: `type report.txt; echo INJECTED` injected nothing, while `type report.txt & echo INJECTED` printed `INJECTED`. `shlex.quote` wraps the value in single quotes, which `cmd.exe` ignores, so the `&` payload still ran ✅[^lab-windows]. Test Windows payloads with `&`, not only `;`.

### `PY-S7` Extract archives with filters
**Prefer:** `tar.extractall(dest, filter="data")` written explicitly, so the behaviour is the same on 3.12 and 3.13; a check of member count and total size before extracting
**Avoid:** `filter="fully_trusted"` for archives from outside; extracting without size limits
**Why:** PEP 706 added extraction filters ✅[^pep706], and since 3.14 `'data'` is the default ✅[^tarfile]. It refused `../escape.txt` with `OutsideDestinationError` and a link to `../../outside` with `LinkOutsideDestinationError`, and wrote `/abs.txt` inside the destination ✅[^lab]. `zipfile` removes `..` components and leading slashes from member names ✅[^zipfile]; both crafted names landed inside the destination ✅[^lab]. Neither protects against decompression bombs: the docs flag `zipfile` for disk exhaustion ✅[^security].
**Windows:** the `'data'` filter refused `..\escape-bs.txt` (the backslash is a separator there) with `OutsideDestinationError` and `C:/abs-drive.txt` and `C:\abs-drive-bs.txt` with `AbsolutePathError`, and extracted the UNC name `//server/share/unc.txt` inside the destination as `server\share\unc.txt` ✅[^lab-windows]. A name with a drive but no root behaved differently from the documentation in 3.15.2: `C:rel-same.txt` was extracted inside a destination on drive `C:`, and `D:rel-other.txt` stopped `extractall` with a plain `ValueError` ("Paths don't have the same drive") after the earlier members had been written ✅[^lab-windows]. The tarfile page says such names are refused with `AbsolutePathError`, marked "Changed in version 3.15.2 (unreleased)" ✅[^tarfile], but the `v3.15.2` tag tests only `os.path.isabs(name)` ✅[^tarfile-v3152]; the `3.15` branch adds the drive test ✅[^tarfile-315]. So on Windows catch `ValueError` next to `tarfile.FilterError`, or reject member names with a drive before extracting. In 3.12.7 without a `filter` argument, `D:rel-other.txt` was written into the current folder of drive `D:`, outside the destination ✅[^lab-windows]. `zipfile` removed drive letters, UNC prefixes and `..` from all six Windows-style names, so every file landed inside its destination ✅[^lab-windows], as its documentation describes ✅[^zipfile].

### `PY-S8` Check paths after resolving them
**Prefer:** `target = (BASE / name).resolve()` then `if not target.is_relative_to(BASE.resolve()): raise PermissionError(name)`
**Avoid:** `os.path.join(BASE, name)` with a name from a request; checking `".." in name`
**Why:** if a segment is absolute, `os.path.join` drops everything before it ✅[^os-path], and `Path` does the same: `Path('/srv/files') / '/etc/passwd'` is `/etc/passwd` ✅[^lab]. Resolving first also collapses `..` ✅[^lab] and symbolic links ✅[^pathlib], so the containment check sees the real target: a link inside the base folder that pointed outside it resolved to its target and failed the check ✅[^rerun].
**Exceptions:** the check holds only while nobody can change the folder tree between the check and the open: a symbolic link swapped in after `resolve()` still redirects the open. Where untrusted users can write inside the base folder, open the path one component at a time relative to a directory descriptor (`os.open` accepts `dir_fd`, and `os.O_NOFOLLOW` refuses a final symbolic link where the C library defines it ✅[^os]), or keep such files in a separate, isolated location.
**Windows:** a segment on another drive or an absolute segment (a drive plus a root) discards the base, while a rooted segment such as `\foo` keeps the base's drive ✅[^os-path]; UNC shares count as drives ✅[^pathlib]. In the lab, against `C:\srv\files`: `D:x`, `C:/Windows` and `\\server\share\x` (or `//server/share/x`) replaced the base, `/Windows` became `C:\Windows`, `C:x` stayed inside, and `..\..\Windows\win.ini` escaped once resolved; the containment check caught every escape ✅[^lab-windows]. Compare against the resolved base: `Path('/srv/files')` has no drive on Windows and `resolve()` adds one, so even `reports/q3.pdf` failed `is_relative_to(Path('/srv/files'))` ✅[^lab-windows].

### `PY-S9` XML needs a current Expat
**Prefer:** checking `pyexpat.EXPAT_VERSION` on the interpreters you deploy (the container had `expat_2.9.0`); the default amplification limits
**Avoid:** interpreters built against old system Expat libraries; turning the protections down
**Why:** the docs warn that Expat before 2.7.2 may be vulnerable to billion-laughs, quadratic-blowup and large-token attacks ✅[^xml]. With Expat 2.9.0, a 771-byte bomb stopped after 0.105 s with "limit on input amplification factor … breached", and an external entity was reported as undefined instead of being fetched ✅[^lab-container]. The stop time varies between runs; the outcome does not. The 3.15 per-parser limits apply only above an activation threshold (8 MiB by default), which the docs advise not to lower below 4 MiB ✅[^pyexpat]; the lab showed the limit firing only once the threshold was lowered ✅[^lab-container].

### `PY-S10` Temporary files from `tempfile`
**Prefer:** `with tempfile.NamedTemporaryFile(dir=workdir, delete=False) as f:` · `with tempfile.TemporaryDirectory() as d:`
**Avoid:** `tempfile.mktemp()`; a fixed name in `/tmp`
**Why:** `mktemp` returns a name that another process can create first; it has been deprecated since 2.3 ✅[^tempfile]. `mkstemp` creates the file atomically and only its creator can read it ✅[^tempfile]; the lab's files were `-rw-------` ✅[^lab].

### `PY-S11` Create secret files private
**Prefer:** `fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)` then `os.fdopen(fd, "w")`
**Avoid:** `open(path, "w")` followed by `os.chmod(path, 0o600)`: the file is readable by others between the two calls
**Why:** `open()` creates files with the process umask, `-rw-r--r--` under umask 022 in the lab ✅[^lab]; `os.open` applies the given mode, masked by the umask, at creation ✅[^os].
**Exceptions:** on Windows, `os.chmod` can set only the read-only flag, and every other mode bit is ignored ✅[^os]. On NTFS, `os.open(…, 0o600)`, `mkstemp` and `open()` all gave `-rw-rw-rw-`, and `0o400` gave a read-only file. Each file kept only the access entries inherited from its folder ✅[^lab-windows], so on Windows put secret files in a folder whose access list is already private. The lab's folder was under the user's temporary folder, and its files inherited only `SYSTEM`, `Administrators` and `OWNER RIGHTS`.

### `PY-S12` SQL placeholders
**Prefer:** `db.execute("select name from users where name = ?", (name,))` · named placeholders `:name` with a dict
**Avoid:** f-strings, `%` or `+` to put values into SQL
**Why:** the `sqlite3` docs warn that string-built queries are open to injection ✅[^sqlite3]; with `name = "nobody' OR '1'='1"` the f-string query returned every user and the placeholder query returned none ✅[^lab]. Placeholders work for values only, not for table or column names: choose those from a fixed list.

### `PY-S13` Keep TLS verification on
**Prefer:** `ctx = ssl.create_default_context()` · `ctx.load_verify_locations(cafile="internal-ca.pem")` for a private certificate authority
**Avoid:** `ssl._create_unverified_context()`; `ctx.check_hostname = False`; `ctx.verify_mode = ssl.CERT_NONE`
**Why:** the default client context requires a valid certificate and checks the host name ✅[^ssl]; the lab printed `CERT_REQUIRED`, `check_hostname: True` and a minimum of TLS 1.2, while the unverified context printed `CERT_NONE` ✅[^lab].

### `PY-S14` No untrusted `str.format` templates
**Prefer:** `string.Template("Hello $name").safe_substitute(name=user.name)`
**Avoid:** `template_from_user.format(user=user)`
**Why:** format fields can contain attribute access and indexing ✅[^string], so a template reached a module global through `__init__.__globals__` and printed `s3cr3t-signing-key` ✅[^lab]. `Template` substitutes names only: `${event.__init__}` stayed literal text ✅[^lab].

### `PY-S15` Limit sizes before parsing
**Prefer:** reject bodies above a fixed byte limit before `json.loads`; keep the integer digit limit at 4,300
**Avoid:** `sys.set_int_max_str_digits(0)` in a service; parsing whatever arrives
**Why:** no known algorithm converts a decimal string to a Python `int` in linear time, so a very long number can take seconds; CPython therefore limits conversions to 4,300 digits by default to mitigate denial of service ✅[^stdtypes]: `int("9" * 5000)` raised `ValueError` ✅[^lab]. On the macOS lab host JSON nested 100,000 levels deep parsed, and 1,000,000 levels raised `RecursionError` after using 16,352 kilobytes (kB) of C stack ✅[^lab]; in the Linux `python:3.15.2-slim` container 100,000 levels, and even 50,000, already raised it after about 8,160 kB ✅[^rerun]. On Windows, with the python.org `python.exe`, which reserves 3,000,000 bytes of main-thread stack, 100,000 levels failed after 2,912 kB, and about 20,600 was the deepest that parsed ✅[^lab-windows]. The depth that fails depends on the platform's C stack, so cap the input size instead of relying on it; depth costs memory and time long before it fails. Regular expressions need the same care (`python/standard-library/regular-expressions.md`).

### `PY-S16` The safe import path
**Prefer:** `python3.15 -I tool.py`, or `-P` / `PYTHONSAFEPATH=1` when isolated mode is too strict
**Avoid:** running a script from a folder that untrusted users can write to; local modules named `random.py`, `json.py` or `email.py`
**Why:** without these flags Python adds the script's folder (or the current folder) to the start of `sys.path`, so a file there shadows the standard library; the docs recommend `-I`, or `-P` when `-I` cannot be used ✅[^security]. The lab's `random.py` was imported without a flag and ignored with `-P` and `-I` ✅[^lab].

### `PY-S17` Audit hooks watch; they do not guard
**Prefer:** `sys.addaudithook(hook)` early in start-up, logging events such as `open`, `subprocess.Popen` and `socket.connect`
**Avoid:** relying on a hook to block an attacker who can already run Python code in the process
**Why:** PEP 578 says the hooks are not a sandbox: they do not try to prevent malicious behaviour ✅[^pep578]. They are good at visibility: the lab's hook recorded `open` and `subprocess.Popen` ✅[^lab].

### `PY-S18` Keep secrets out of `repr`
**Prefer:** `password: str = field(repr=False)` · a `__repr__` that prints `password='***'`
**Avoid:** logging configuration objects whose default `repr` includes credentials
**Why:** fields marked `repr=False` are left out of the generated `__repr__` ✅[^dataclasses]: the lab printed `DbConfig(host='db.internal')` ✅[^lab]. The `repr` also appears where it is less obvious: `print()`, `str()` and an f-string field without a format call `__str__`, whose default implementation calls `__repr__` ✅[^datamodel], and a dataclass defines no `__str__`, so the lab's `print(DbConfig(...))` showed the generated `repr` ✅[^lab]. A traceback shows local variables only when asked: `traceback.TracebackException(..., capture_locals=True)` records their representations ✅[^traceback], and `python -m unittest --locals` shows them ✅[^unittest]; error reporters configured to capture locals do the same.

### `PY-S19` Read the module's security note
**Prefer:** checking the Security Considerations list before using a module that appears on it
**Avoid:** `http.server` as a production server; `logging.config.listen()` on an open port; MD5 (Message-Digest 5) or SHA-1 for security
**Why:** the documentation keeps one page listing the modules with security considerations: among them `hashlib` (`usedforsecurity`), `http.server` (not for production), `logging` (configuration uses `eval()`), `multiprocessing` and `shelve` (pickle), `random`, `ssl`, `subprocess`, `tempfile`, `xml` and `zipfile` ✅[^security].

## Takeaways
- Generate tokens with `secrets`, compare them with `hmac.compare_digest`, and hash passwords with `scrypt` or 600,000-iteration PBKDF2. [rule-candidate]
- Never call `pickle.loads`, `eval` or `ast.literal_eval` on data from outside the program. [rule-candidate]
- Never build shell commands or SQL from input: pass argument lists, bind SQL values with placeholders, pick SQL table and column names from a fixed list, and use `shlex.quote` only when a POSIX shell cannot be avoided. [rule-candidate]
- Extract archives with `filter="data"`, and resolve paths before checking that they stay inside the base folder. [rule-candidate]
- Never disable TLS verification; add a private CA instead.
- Run tools with `-I` or `-P` in folders others can write to.

## Verification status
- Verified: 141 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- Lab: CPython 3.15.2 (`python3.15 -I`), macOS 26.1 arm64 (Apple M2), 2026-12-01; scripts `probe_security.py` and `bench_passwords.py` (3 runs) and their outputs in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.8, with the timing lines of all three `bench_passwords.py` runs in §4.3; every payload harmless and confined to a temporary folder. Rank 1 (primary measurement). Backs: Summary, Scope, Catalog, Lookup notes. [^lab]
- Windows lab: CPython 3.15.2, the python.org build (`python -I`), Windows 11 Pro 10.0.26300 x64 (Intel Core i7-10750H), 2026-12-02; scripts `probe_security_windows.py`, `probe_security_win.py` (`probe_security.py` adapted for Windows), `json_depth_win.py` and `tar_drive_win.py` and their outputs in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.8 (Windows runs). A first run of `probe_security_windows.py` in CPython 3.12.7 printed the same results, and `tar_drive_win.py` also ran in 3.12.7. Every payload harmless; the one file the 3.12.7 run wrote outside its destination was deleted. Rank 1 (primary measurement). Backs: Scope, Catalog `PY-S6` to `PY-S8`, `PY-S10`, `PY-S11`, `PY-S13`, `PY-S15` to `PY-S17`; Lookup notes `PY-S6` to `PY-S8`, `PY-S11`, `PY-S15`. [^lab-windows]
- Native quiet pass on Windows: CPython 3.15.2, the python.org default build (`python -I`), Windows 11 Pro 10.0.26300 x64 on the same laptop (Intel Core i7-10750H), 2026-12-03, with nothing else running; CPU affinity on 8 logical CPUs, each run started only when the Windows CPU use was below 15%; `bench_passwords.py` run 3 times, timing lines in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.3, method in §2.2. Rank 1 (primary measurement). Backs: Catalog `PY-S3`, Lookup notes `PY-S3`. [^quiet-win]
- Quiet pass on x86-64: CPython 3.15.2 default build (`python3 -I`) in the `python:3.15.2-slim` linux/amd64 container, `--network none`, pinned to 8 virtual CPUs, on Windows 11 x64 (Intel Core i7-10750H, Docker Desktop), 2026-12-02, with nothing else running (1-minute load average 0.56 to 0.64); `bench_passwords.py` run 3 times, timing lines in `python/best-practices/python-best-practices-lab-deep-dive.md` §4.3. Rank 1 (primary measurement). Backs: Catalog `PY-S3`, Lookup notes `PY-S3`. [^quiet-x86]
- Lab container: `python:3.15.2-slim` (CPython 3.15.2, Expat 2.9.0), `--network none`, 2026-12-01; script `probe_xml.py` and its output in the same deep dive, §4.8. Rank 1 (primary measurement). Backs: Summary, Scope, Catalog `PY-S9`, Lookup notes `PY-S9`. [^lab-container]
- Re-run: `python:3.15.2-slim` (CPython 3.15.2, Expat 2.9.0, OpenSSL 3.5.9), `--network none`, 2026-12-02: `probe_security.py` and `probe_xml.py` from the deep dive §4.8 showed the same behaviour as the lab, except that `json.loads("[" * 100_000 + "]" * 100_000)` raised `RecursionError: Stack overflow (used 8160 kB) while decoding a JSON array from a unicode string`, as did 50,000 levels in the main thread and in a worker thread (stack limit 8 MiB); the reported use varies with the call site and run between 8,156 and 8,160 kB (a second run of `probe_security.py` printed 8156 kB for both 100,000 and 1,000,000 levels, a direct call 8160 kB and a worker thread 8156 kB); a symbolic link `base/link.txt` pointing to a file outside `base` resolved to that file, and `is_relative_to(base.resolve())` was `False`. Rank 1 (primary measurement). Backs: Catalog `PY-S15`; Lookup notes `PY-S8`, `PY-S15`. [^rerun]
- [secrets — Generate secure random numbers for managing secrets](https://docs.python.org/3/library/secrets.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-S1`. [^secrets]
- [hmac — Keyed-Hashing for Message Authentication](https://docs.python.org/3/library/hmac.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-S2`. [^hmac]
- [hashlib — Secure hashes and message digests](https://docs.python.org/3/library/hashlib.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-S3`. [^hashlib]
- [pickle — Python object serialization](https://docs.python.org/3/library/pickle.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-S4`. [^pickle]
- [Security Considerations](https://docs.python.org/3/library/security_warnings.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-S4`, `PY-S16`, `PY-S19`; Lookup notes `PY-S7`. [^security]
- [ast — Abstract syntax trees](https://docs.python.org/3/library/ast.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-S5` (`literal_eval`). [^ast]
- [subprocess — Subprocess management](https://docs.python.org/3/library/subprocess.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-S6` (security considerations). [^subprocess]
- [shlex — Simple lexical analysis](https://docs.python.org/3/library/shlex.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-S6`. [^shlex]
- [tarfile — Read and write tar archive files](https://docs.python.org/3/library/tarfile.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-S7`; Lookup notes `PY-S7` (names with a drive refused, "Changed in version 3.15.2 (unreleased)", page read on 2026-12-02). [^tarfile]
- [CPython source: Lib/tarfile.py at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Lib/tarfile.py) — CPython core developers, 2026. Rank 1. Backs: Lookup notes `PY-S7` (the filter raises `AbsolutePathError` only when `os.path.isabs(name)` is true; read on 2026-12-02). [^tarfile-v3152]
- [CPython source: Lib/tarfile.py on the 3.15 branch](https://github.com/python/cpython/blob/3.15/Lib/tarfile.py) — CPython core developers, living. Rank 1. Backs: Lookup notes `PY-S7` (the condition also tests `os.path.splitdrive(name)[0]`; read on 2026-12-02). [^tarfile-315]
- [PEP 706 – Filter for tarfile.extractall](https://peps.python.org/pep-0706/) — Petr Viktorin, 2023. Rank 1. Backs: Catalog `PY-S7`. [^pep706]
- [zipfile — Work with ZIP archives](https://docs.python.org/3/library/zipfile.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-S7`; Lookup notes `PY-S7` (drive letters, UNC prefixes and leading slashes stripped on extraction). [^zipfile]
- [os.path — Common pathname manipulations](https://docs.python.org/3/library/os.path.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-S8` (`join`); Lookup notes `PY-S8` (`join` on Windows: drives and rooted segments). [^os-path]
- [pathlib — Object-oriented filesystem paths](https://docs.python.org/3/library/pathlib.html#pathlib.Path.resolve) — Python Software Foundation, living. Rank 1. Backs: Lookup notes `PY-S8` (`resolve()` resolves symbolic links; UNC shares count as drives). [^pathlib]
- [XML Processing Modules](https://docs.python.org/3/library/xml.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-S9` (XML security). [^xml]
- [xml.parsers.expat — Fast XML parsing using Expat](https://docs.python.org/3/library/pyexpat.html) — Python Software Foundation, living. Rank 1. Backs: Lookup notes `PY-S9` (activation threshold). [^pyexpat]
- [tempfile — Generate temporary files and directories](https://docs.python.org/3/library/tempfile.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-S10`. [^tempfile]
- [os — Miscellaneous operating system interfaces](https://docs.python.org/3/library/os.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-S11` (`os.open` mode and umask). [^os]
- [sqlite3 — DB-API 2.0 interface for SQLite databases](https://docs.python.org/3/library/sqlite3.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-S12`. [^sqlite3]
- [ssl — TLS/SSL wrapper for socket objects](https://docs.python.org/3/library/ssl.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-S13`. [^ssl]
- [string — Common string operations](https://docs.python.org/3/library/string.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-S14` (format string syntax). [^string]
- [Built-in Types](https://docs.python.org/3/library/stdtypes.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-S15` (integer string conversion length limitation). [^stdtypes]
- [PEP 578 – Python Runtime Audit Hooks](https://peps.python.org/pep-0578/) — Steve Dower, 2018. Rank 1. Backs: Catalog `PY-S17`. [^pep578]
- [dataclasses — Data Classes](https://docs.python.org/3/library/dataclasses.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-S18` (`repr=False`). [^dataclasses]
- [3. Data model](https://docs.python.org/3/reference/datamodel.html) — Python Software Foundation, living. Rank 1. Backs: Lookup notes `PY-S18` (`__str__` calls `__repr__` by default). [^datamodel]
- [traceback — Print or retrieve a stack traceback](https://docs.python.org/3/library/traceback.html) — Python Software Foundation, living. Rank 1. Backs: Lookup notes `PY-S18` (`capture_locals`). [^traceback]
- [unittest — Unit testing framework](https://docs.python.org/3/library/unittest.html) — Python Software Foundation, living. Rank 1. Backs: Lookup notes `PY-S18` (`--locals`). [^unittest]
- [Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) — OWASP Cheat Sheet Series, living. Rank 3. Backs: Catalog `PY-S3` (work factors). [^owasp-passwords]

## Related
- `python/best-practices/index.md` — all catalogs.
- `python/best-practices/python-best-practices-lab-deep-dive.md` — the scripts and outputs behind every row (§4.8).
- `security/` — token storage and revocation across languages.
- `python/best-practices/text-files-and-data-formats.md` — parsing the same data formats correctly.
- `python/standard-library/regular-expressions.md` — avoiding catastrophic backtracking on input.
