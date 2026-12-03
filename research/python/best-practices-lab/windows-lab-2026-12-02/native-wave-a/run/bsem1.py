import multiprocessing as mp, sys
if __name__ == "__main__":
    for n in (1, 2, 3):
        b = mp.BoundedSemaphore(n)
        try: b.release(); print(sys.platform, f"BoundedSemaphore({n}).release() on a full semaphore: no error")
        except ValueError as e: print(sys.platform, f"BoundedSemaphore({n}).release() on a full semaphore: ValueError: {e}")
