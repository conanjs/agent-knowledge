"""AS6 direct-mode lag as a function of the wait_for timeout: does the lag track the wait_for's own timer?"""
import asyncio, threading, time, sys
async def main():
    loop = asyncio.get_running_loop()
    for tmo in (1.0, 2.0, 3.0):
        fut = loop.create_future()
        def resolve():
            time.sleep(0.05); fut.set_result(time.perf_counter())
        threading.Thread(target=resolve).start()
        try:
            sent = await asyncio.wait_for(fut, timeout=tmo)
            print(f"wait_for timeout={tmo}: woke {time.perf_counter() - sent:.3f} s after the thread resolved the future")
        except TimeoutError:
            print(f"wait_for timeout={tmo}: TimeoutError")
print(sys.version.split()[0]); asyncio.run(main())
