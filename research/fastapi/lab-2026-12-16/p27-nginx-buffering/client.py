import sys, time, httpx
for base in ["http://app:8000", "http://proxy"]:
    for path in ["/stream", "/stream-no-buffer", "/sse"]:
        t = time.perf_counter(); arrivals = []
        with httpx.stream("GET", base + path, timeout=30) as r:
            for chunk in r.iter_raw():
                arrivals.append(round(time.perf_counter() - t, 1))
        print(f"{base:16s} {path:18s} chunk arrival times (s): {arrivals}  x-accel-buffering={r.headers.get('x-accel-buffering')}")
