import sys, threading, time
class WPRWLock:
    def __init__(self): self._cv = threading.Condition(); self._readers = 0; self._writer = False; self._waiting_writers = 0
    def acquire_read(self):
        with self._cv:
            if not self._cv.wait_for(lambda: not self._writer and self._waiting_writers == 0, timeout=5):
                raise TimeoutError("reader")
            self._readers += 1
    def release_read(self):
        with self._cv:
            self._readers -= 1
            if self._readers == 0: self._cv.notify_all()
    def acquire_write(self, timeout=5):
        with self._cv:
            self._waiting_writers += 1
            try:
                if not self._cv.wait_for(lambda: not self._writer and self._readers == 0, timeout=timeout):
                    raise TimeoutError("writer")
            finally:
                self._waiting_writers -= 1
            self._writer = True
    def release_write(self):
        with self._cv:
            self._writer = False; self._cv.notify_all()
RWLock = WPRWLock
rw, stop, reads = RWLock(), threading.Event(), [0]
def reader(offset):
    time.sleep(offset)
    while not stop.is_set():
        rw.acquire_read(); time.sleep(0.02); reads[0] += 1; rw.release_read()
readers = [threading.Thread(target=reader, args=(i * 0.005,)) for i in range(4)]
[r.start() for r in readers]; time.sleep(0.1)
t0 = time.perf_counter()
try:
    rw.acquire_write(timeout=2); print(f"writer got in after {time.perf_counter() - t0:.2f} s"); rw.release_write()
except TimeoutError as e:
    print(f"writer: TimeoutError after {time.perf_counter() - t0:.2f} s while readers completed {reads[0]} reads")
stop.set(); [r.join() for r in readers]
print(sys.version.split()[0], "| GIL:", sys._is_gil_enabled())
