import asyncio
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from fastapi.sse import EventSourceResponse
app = FastAPI()
async def lines():
    for i in range(4):
        yield f"line {i}\n"
        await asyncio.sleep(1)
@app.get("/stream")
def stream(): return StreamingResponse(lines(), media_type="text/plain")
@app.get("/stream-no-buffer")
def stream_nb(): return StreamingResponse(lines(), media_type="text/plain", headers={"X-Accel-Buffering": "no"})
@app.get("/sse", response_class=EventSourceResponse)
async def sse():
    for i in range(4):
        yield {"n": i}
        await asyncio.sleep(1)
