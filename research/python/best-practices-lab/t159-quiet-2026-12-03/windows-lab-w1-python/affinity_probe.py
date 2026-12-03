"""T-160: does os.process_cpu_count() follow the CPU affinity on Windows?
Prints the process's Windows affinity mask (GetProcessAffinityMask), os.cpu_count(), os.process_cpu_count(),
whether os.sched_getaffinity exists, and the default worker counts of the two executors that use process_cpu_count().
Run: python -I affinity_probe.py              (the affinity the process inherited or was started with)
     python -I affinity_probe.py --set 0x3    (the script first restricts its own process with SetProcessAffinityMask)"""
import concurrent.futures, ctypes, os, sys
from ctypes import wintypes

k32 = ctypes.WinDLL("kernel32", use_last_error=True)
k32.GetCurrentProcess.restype = wintypes.HANDLE
k32.GetProcessAffinityMask.argtypes = [wintypes.HANDLE, ctypes.POINTER(ctypes.c_size_t), ctypes.POINTER(ctypes.c_size_t)]
k32.GetProcessAffinityMask.restype = wintypes.BOOL
k32.SetProcessAffinityMask.argtypes = [wintypes.HANDLE, ctypes.c_size_t]
k32.SetProcessAffinityMask.restype = wintypes.BOOL
k32.GetActiveProcessorCount.argtypes = [wintypes.WORD]
k32.GetActiveProcessorCount.restype = wintypes.DWORD
ALL_PROCESSOR_GROUPS = 0xFFFF


def masks():
    proc, system = ctypes.c_size_t(), ctypes.c_size_t()
    if not k32.GetProcessAffinityMask(k32.GetCurrentProcess(), ctypes.byref(proc), ctypes.byref(system)):
        raise ctypes.WinError(ctypes.get_last_error())
    return proc.value, system.value


if __name__ == "__main__":
    if "--set" in sys.argv:
        mask = int(sys.argv[sys.argv.index("--set") + 1], 0)
        if not k32.SetProcessAffinityMask(k32.GetCurrentProcess(), mask):
            raise ctypes.WinError(ctypes.get_last_error())
    proc, system = masks()
    print(sys.version.split()[0], "| GIL enabled:", sys._is_gil_enabled(), "| -X cpu_count:", sys._get_cpu_count_config())
    print(f"process affinity mask {proc:#x} ({proc.bit_count()} CPUs) | system mask {system:#x} ({system.bit_count()} CPUs)"
          f" | GetActiveProcessorCount(ALL_PROCESSOR_GROUPS) {k32.GetActiveProcessorCount(ALL_PROCESSOR_GROUPS)}")
    print("os.cpu_count():", os.cpu_count(), "| os.process_cpu_count():", os.process_cpu_count(),
          "| process_cpu_count is cpu_count:", os.process_cpu_count is os.cpu_count,
          "| hasattr(os, 'sched_getaffinity'):", hasattr(os, "sched_getaffinity"))
    with concurrent.futures.ThreadPoolExecutor() as tex:
        t_workers = tex._max_workers
    pex = concurrent.futures.ProcessPoolExecutor()
    p_workers = pex._max_workers
    pex.shutdown()
    print("default max_workers: ThreadPoolExecutor", t_workers, "| ProcessPoolExecutor", p_workers)
