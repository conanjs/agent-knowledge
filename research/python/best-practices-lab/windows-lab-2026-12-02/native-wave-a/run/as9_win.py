"""AS9 on Windows: SIGUSR1 and SIGUSR2 do not exist there, so this uses SIGINT; and the event loop's add_signal_handler.
Run: python -I as9_win.py"""
import asyncio, signal, sys, threading

print(sys.version.split()[0], "|", sys.platform, "| SIGUSR1 defined:", hasattr(signal, "SIGUSR1"),
      "| signals defined:", sorted(s.name for s in signal.Signals))


async def main():
    loop = asyncio.get_running_loop()
    print("event loop:", type(loop).__name__)
    try:
        loop.add_signal_handler(signal.SIGINT, lambda: None)
        print("loop.add_signal_handler(SIGINT): ok")
    except NotImplementedError as e:
        print("loop.add_signal_handler(SIGINT): NotImplementedError", e)
    handled = []
    old = signal.signal(signal.SIGINT, lambda *a: handled.append(threading.current_thread().name))
    signal.raise_signal(signal.SIGINT)
    await asyncio.sleep(0.05)
    signal.signal(signal.SIGINT, old)
    print("signal.signal(SIGINT) handler, after raise_signal: ran in", handled)
    errs = []
    def from_thread():
        try:
            signal.signal(signal.SIGINT, lambda *a: None)
        except ValueError as e:
            errs.append(str(e))
    t = threading.Thread(target=from_thread); t.start(); t.join(5)
    print("signal.signal() from another thread: ValueError:", errs)

asyncio.run(main())
