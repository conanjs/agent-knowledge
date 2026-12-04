"""PY-S3 cost of a plain hash versus password hashes, for python/best-practices/security.md.
Run 3 times: run.sh python3.15 bench_passwords.py _run1   (then _run2, _run3)
7 interleaved rounds: each round times every hash once (timeit, `number` calls); printed per call: min and median of the rounds."""
import hashlib, os, statistics, sys, timeit

pw, salt = b"correct horse battery staple", bytes(range(16))
cases = (
    ("sha256(salt + password)", lambda: hashlib.sha256(salt + pw).digest(), 100_000),
    ("pbkdf2_hmac sha256, 600,000 iterations", lambda: hashlib.pbkdf2_hmac("sha256", pw, salt, 600_000), 1),
    ("scrypt n=2**17 r=8 p=1", lambda: hashlib.scrypt(pw, salt=salt, n=2**17, r=8, p=1, maxmem=256 * 2**20), 1),
)
print(sys.version.split()[0], "| load average at start:", " ".join(f"{x:.2f}" for x in (os.getloadavg() if hasattr(os, "getloadavg") else (float("nan"),) * 3)))
samples = {label: [] for label, _, _ in cases}
for _ in range(7):
    for label, fn, number in cases:
        samples[label].append(timeit.timeit(fn, number=number) / number)
for label, _, number in cases:
    xs = samples[label]
    print(f"{label:40s} min {min(xs) * 1e3:10.5f} ms | median {statistics.median(xs) * 1e3:10.5f} ms per call ({number:,} calls x 7 rounds)")
base = statistics.median(samples[cases[0][0]])
for label, _, _ in cases[1:]:
    print(f"{label:40s} median is {statistics.median(samples[label]) / base:,.0f} times the sha256 median")
print("load average at end:", " ".join(f"{x:.2f}" for x in (os.getloadavg() if hasattr(os, "getloadavg") else (float("nan"),) * 3)))
