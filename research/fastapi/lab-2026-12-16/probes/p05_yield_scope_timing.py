# When the code after `yield` runs for scope None (default), "function" and "request",
# relative to the handler, the response body being sent, and a background task.
import asyncio, httpx
from typing import Annotated
from fastapi import BackgroundTasks, Depends, FastAPI

log = []
def make(name):
    async def dep():
        log.append(f"{name}: before yield")
        yield name
        log.append(f"{name}: after yield")
    return dep

app = FastAPI()

def route(path, scope):
    dep = make(f"dep(scope={scope})")
    @app.get(path)
    async def h(v: Annotated[str, Depends(dep, scope=scope)], bt: BackgroundTasks):
        bt.add_task(lambda: log.append("background task"))
        log.append("handler returns")
        return {}

for p, s in [("/default", None), ("/function", "function"), ("/request", "request")]:
    route(p, s)

async def asgi_logger(scope, receive, send):
    async def send_wrapper(msg):
        if msg["type"] == "http.response.body" and not msg.get("more_body"):
            log.append("response body sent")
        await send(msg)
    await app(scope, receive, send_wrapper)

async def main():
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=asgi_logger), base_url="http://t") as c:
        for p in ["/default", "/function", "/request"]:
            log.clear(); await c.get(p); print(p, "->", " | ".join(log))
asyncio.run(main())
