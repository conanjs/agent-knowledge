# T-217: JSON rendering speed on FastAPI 0.168.1: response model vs plain dicts vs ORJSONResponse.
# One run; numbers depend on the machine, the claim rests on the ordering and on the warnings.
import subprocess, sys, time, warnings, asyncio
subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--disable-pip-version-check", "orjson"], check=True, capture_output=True)
import orjson, httpx
from pydantic import BaseModel
from fastapi import FastAPI
from fastapi.responses import ORJSONResponse, JSONResponse
print("orjson", orjson.__version__)

class Item(BaseModel):
    id: int; name: str; price: float; tags: list[str]

ROWS = [{"id": i, "name": f"item {i}", "price": i * 1.5, "tags": ["a", "b", "c"]} for i in range(2000)]
app = FastAPI()

@app.get("/model")
def by_model() -> list[Item]: return ROWS
@app.get("/dicts")
def by_dicts(): return ROWS
@app.get("/orjson", response_class=ORJSONResponse)
def by_orjson(): return ROWS
@app.get("/orjson-direct")
def orjson_direct(): return ORJSONResponse(ROWS)
@app.get("/json-direct")
def json_direct(): return JSONResponse(ROWS)

async def main():
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
        for path in ["/model", "/dicts", "/orjson", "/orjson-direct", "/json-direct"]:
            with warnings.catch_warnings(record=True) as w:
                warnings.simplefilter("always")
                r = await c.get(path)
            assert r.status_code == 200 and len(r.json()) == 2000, (path, r.status_code)
            for _ in range(5): await c.get(path)  # warm up
            t = time.perf_counter()
            for _ in range(50): await c.get(path)
            dt = (time.perf_counter() - t) / 50 * 1000
            print(f"{path:15s} {dt:7.2f} ms/request  bytes={len(r.content)}  content-type={r.headers['content-type']}  warnings={sorted({x.category.__name__ + ':' + str(x.message)[:90] for x in w})}")
asyncio.run(main())
