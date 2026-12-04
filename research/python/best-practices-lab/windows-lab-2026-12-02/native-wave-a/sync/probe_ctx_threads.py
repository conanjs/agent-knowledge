import asyncio, contextvars, sys, threading
rid = contextvars.ContextVar("rid", default="-")
async def main():
    rid.set("req1")
    loop = asyncio.get_running_loop()
    out = {}
    out["asyncio.to_thread"] = await asyncio.to_thread(rid.get)
    out["loop.run_in_executor"] = await loop.run_in_executor(None, rid.get)
    box = []
    t = threading.Thread(target=lambda: box.append(rid.get())); t.start(); t.join()
    out["threading.Thread"] = box[0]
    print(sys.version.split()[0], "| GIL:", sys._is_gil_enabled(), "| thread_inherit_context:", sys.flags.thread_inherit_context, "|", out)
asyncio.run(main())
