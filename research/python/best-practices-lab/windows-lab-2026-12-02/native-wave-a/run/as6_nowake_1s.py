import asyncio, threading, time, sys
async def main():
    loop = asyncio.get_running_loop()
    fut = loop.create_future()
    def resolve():
        time.sleep(1.0); fut.set_result(time.perf_counter())
    def watchdog():
        time.sleep(4.0); loop.call_soon_threadsafe(lambda: None)   # the only other wake-up source
    threading.Thread(target=resolve).start(); threading.Thread(target=watchdog, daemon=True).start()
    sent = await fut                                                # no timeout, no timer pending
    print(f"{sys.version.split()[0]} GIL {sys._is_gil_enabled()}: woke {time.perf_counter() - sent:.3f} s after the direct set_result (resolver slept 1.0 s, watchdog at 4 s)")
asyncio.run(main())
