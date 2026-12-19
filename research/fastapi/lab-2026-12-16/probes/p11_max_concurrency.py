# Depends(max_concurrency=N): peak concurrent calls of a dependency with 20 concurrent requests.
import asyncio, httpx
from typing import Annotated
from fastapi import Depends, FastAPI

active = 0; peak = 0
async def limited():
    global active, peak
    active += 1; peak = max(peak, active)
    await asyncio.sleep(0.1)
    active -= 1
    return True

Limited = Annotated[bool, Depends(limited, max_concurrency=3)]
app = FastAPI()
@app.get("/a")
async def a(_: Limited): return {}
@app.get("/b")
async def b(_: Limited): return {}
@app.get("/c")
async def c(_: Annotated[bool, Depends(limited, max_concurrency=3)]): return {}
@app.get("/d")
async def d(_: Annotated[bool, Depends(limited, max_concurrency=3)]): return {}

async def main():
    global peak
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as cl:
        peak = 0; await asyncio.gather(*[cl.get(p) for p in ["/a", "/b"] * 10]); print("shared alias across /a and /b: peak", peak)
        peak = 0; await asyncio.gather(*[cl.get(p) for p in ["/c", "/d"] * 10]); print("separate Depends() on /c and /d: peak", peak)
asyncio.run(main())
