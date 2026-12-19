# Is a request-scoped `yield` resource still open in a background task and while a StreamingResponse streams?
import asyncio, httpx
from typing import Annotated
from fastapi import BackgroundTasks, Depends, FastAPI
from fastapi.responses import StreamingResponse

class Res:
    def __init__(self): self.closed = False

def make():
    async def dep():
        r = Res(); yield r; r.closed = True
    return dep

app = FastAPI()
seen = {}
for scope in [None, "request", "function"]:
    dep = make()
    def routes(dep, scope):
        async def bg(r: Annotated[Res, Depends(dep, scope=scope)], tasks: BackgroundTasks):
            tasks.add_task(lambda: seen.__setitem__(f"bg scope={scope}", "closed" if r.closed else "open"))
            return {}
        async def stream(r: Annotated[Res, Depends(dep, scope=scope)]):
            async def gen():
                for i in range(2):
                    yield f"chunk {i}: resource {'closed' if r.closed else 'open'}\n"
            return StreamingResponse(gen(), media_type="text/plain")
        app.get(f"/bg/{scope}")(bg); app.get(f"/stream/{scope}")(stream)
    routes(dep, scope)

async def main():
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://t") as c:
        for scope in [None, "request", "function"]:
            await c.get(f"/bg/{scope}")
            r = await c.get(f"/stream/{scope}")
            print(f"scope={scope}: stream body = {r.text.strip()!r}")
    print(seen)
asyncio.run(main())
