# A blocking call inside `async def` versus `def` versus await asyncio.sleep: 5 concurrent requests of 0.5 s each.
import asyncio, time, httpx
from fastapi import FastAPI

app = FastAPI()

@app.get("/async-blocking")
async def async_blocking():
    time.sleep(0.5); return {}

@app.get("/sync-blocking")
def sync_blocking():
    time.sleep(0.5); return {}

@app.get("/async-await")
async def async_await():
    await asyncio.sleep(0.5); return {}

@app.get("/ping")
async def ping():
    return {}

async def run(path):
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
        t = time.perf_counter()
        async def timed_ping():
            # sent right after the five requests started; its answer time is measured from t
            await c.get("/ping"); return time.perf_counter() - t
        res = await asyncio.gather(*[c.get(path) for _ in range(5)], timed_ping())
        return round(time.perf_counter() - t, 2), round(res[-1], 2)

async def main():
    for p in ["/async-blocking", "/sync-blocking", "/async-await"]:
        total, ping = await run(p)
        print(f"{p}: 5 requests took {total}s; a /ping sent with them was answered after {ping}s")

asyncio.run(main())
