# How many `def` path operations run at once, by default and with a raised limiter.
import asyncio, threading, time
import anyio.to_thread, httpx
from fastapi import FastAPI

app = FastAPI()
lock = threading.Lock(); active = 0; peak = 0

@app.get("/sync")
def sync_handler():
    global active, peak
    with lock:
        active += 1; peak = max(peak, active)
    time.sleep(1.0)
    with lock:
        active -= 1
    return {"ok": True}

async def burst(n):
    global peak
    peak = 0
    t = time.perf_counter()
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
        await asyncio.gather(*[c.get("/sync") for _ in range(n)])
    return peak, round(time.perf_counter() - t, 2)

async def main():
    lim = anyio.to_thread.current_default_thread_limiter()
    print("default total_tokens:", lim.total_tokens)
    print("100 requests, default limiter -> peak, seconds:", await burst(100))
    lim.total_tokens = 100
    print("100 requests, total_tokens=100 -> peak, seconds:", await burst(100))

asyncio.run(main())
