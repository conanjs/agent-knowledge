import asyncio, concurrent.futures as cf, contextvars, sys
rid = contextvars.ContextVar("rid", default="-")
async def handle(name, loop, pool):
    rid.set(name)
    return name, await loop.run_in_executor(pool, rid.get), await asyncio.to_thread(rid.get)
async def main():
    loop = asyncio.get_running_loop()
    with cf.ThreadPoolExecutor(max_workers=1) as pool:
        out = [await handle(n, loop, pool) for n in ("req1", "req2")]
    print(sys.version.split()[0], "| GIL:", sys._is_gil_enabled(), "| (task value, run_in_executor saw, to_thread saw):", out)
asyncio.run(main())
