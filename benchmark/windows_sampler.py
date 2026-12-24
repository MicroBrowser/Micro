"""Windows process-tree accounting for the local benchmark (CPython)."""
import _winapi
import ctypes as ct
from ctypes import wintypes as wt
import os
from pathlib import Path
import subprocess
import time

kernel = ct.WinDLL("kernel32", use_last_error=True)


def api(name, result, *args):
    function = getattr(kernel, name)
    function.restype = result
    function.argtypes = args
    return function


create_job = api("CreateJobObjectW", wt.HANDLE, wt.LPVOID, wt.LPCWSTR)
assign = api("AssignProcessToJobObject", wt.BOOL, wt.HANDLE, wt.HANDLE)
terminate = api("TerminateJobObject", wt.BOOL, wt.HANDLE, wt.UINT)
resume = api("ResumeThread", wt.DWORD, wt.HANDLE)
query = api("QueryInformationJobObject", wt.BOOL, wt.HANDLE, ct.c_int, wt.LPVOID, wt.DWORD, wt.LPVOID)
open_process = api("OpenProcess", wt.HANDLE, wt.DWORD, wt.BOOL, wt.DWORD)
memory = api("K32GetProcessMemoryInfo", wt.BOOL, wt.HANDLE, wt.LPVOID, wt.DWORD)
physical = api("GlobalMemoryStatusEx", wt.BOOL, wt.LPVOID)


def ram_mb():
    # MEMORYSTATUSEX starts with two DWORDs followed by total physical bytes.
    status = (ct.c_uint64 * 8)(64)
    return round(status[1] / 2**20, 1) if physical(status) else None


def discover():
    locations = {
        "chrome": "Google/Chrome/Application/chrome.exe",
        "edge": "Microsoft/Edge/Application/msedge.exe",
        "brave": "BraveSoftware/Brave-Browser/Application/brave.exe",
        "vivaldi": "Vivaldi/Application/vivaldi.exe",
        "firefox": "Mozilla Firefox/firefox.exe",
        "firefox-developer": "Firefox Developer Edition/firefox.exe",
        "zen": "Zen Browser/zen.exe",
        "librewolf": "LibreWolf/librewolf.exe",
        "opera": "Programs/Opera/opera.exe",
    }
    for key in ("ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"):
        if root := os.getenv(key):
            for browser, relative in locations.items():
                candidate = Path(root) / relative
                if candidate.is_file():
                    yield browser, str(candidate)


class WindowsRun:
    """Start suspended so the browser cannot spawn children outside the job."""

    def __init__(self, command, env):
        self.job = create_job(None, None)
        if not self.job:
            raise ct.WinError(ct.get_last_error())
        self.process = None
        try:
            self.process, thread, _, _ = _winapi.CreateProcess(
                command[0], subprocess.list2cmdline(command), None, None, False,
                0x00000004, env, None, subprocess.STARTUPINFO(),  # CREATE_SUSPENDED
            )
            try:
                if not assign(self.job, self.process) or resume(thread) == 0xffffffff:
                    error = ct.WinError(ct.get_last_error())
                    _winapi.TerminateProcess(self.process, 1)
                    raise error
            finally:
                _winapi.CloseHandle(thread)
        except BaseException:
            self.close()
            raise

    def poll(self):
        return None if _winapi.WaitForSingleObject(self.process, 0) == 258 else 0

    def stats(self, *, process_cpu=None):
        # JobObjectBasicAccountingInformation includes exited children too.
        accounting = (ct.c_int64 * 6)()
        if not query(self.job, 1, accounting, ct.sizeof(accounting), None):
            raise ct.WinError(ct.get_last_error())
        ticks = accounting[0] + accounting[1]
        capacity = 64
        while True:
            # JobObjectBasicProcessIdList has two DWORD counts and pointer-sized PIDs.
            data = ct.create_string_buffer(8 + capacity * ct.sizeof(ct.c_size_t))
            if query(self.job, 3, data, ct.sizeof(data), None):
                break
            if ct.get_last_error() != 234:  # ERROR_MORE_DATA
                raise ct.WinError(ct.get_last_error())
            capacity *= 2
        count = wt.DWORD.from_buffer(data, 4).value
        pids = (ct.c_size_t * count).from_buffer(data, 8)
        rss = 0
        for pid in pids:
            handle = open_process(0x1000, False, pid)  # PROCESS_QUERY_LIMITED_INFORMATION
            if handle:
                try:
                    if process_cpu is not None:
                        times = (ct.c_uint64 * 4)()
                        if kernel.GetProcessTimes(wt.HANDLE(handle), *[ct.byref(times, n*8) for n in range(4)]):
                            process_cpu[pid] = (times[2] + times[3]) / 10000
                    # PROCESS_MEMORY_COUNTERS: two DWORDs, peak and current working sets.
                    counters = ct.create_string_buffer(8 + 8 * ct.sizeof(ct.c_size_t))
                    if memory(handle, counters, ct.sizeof(counters)):
                        rss += ct.c_size_t.from_buffer(counters, 8 + ct.sizeof(ct.c_size_t)).value
                finally:
                    _winapi.CloseHandle(handle)
        return ticks, rss / 1024

    def wait_for_exit(self, timeout):
        # The main process can exit before WebView2 releases the profile.
        # Wait for the entire job, including the browser and renderer children.
        deadline = time.monotonic() + timeout
        accounting = (ct.c_int64 * 6)()
        while True:
            if not query(self.job, 1, accounting, ct.sizeof(accounting), None):
                raise ct.WinError(ct.get_last_error())
            # JOBOBJECT_BASIC_ACCOUNTING_INFORMATION.ActiveProcesses
            if wt.DWORD.from_buffer(accounting, 40).value == 0:
                return True
            if time.monotonic() >= deadline:
                return False
            time.sleep(0.05)

    def close(self):
        try:
            if self.process:
                try:
                    terminate(self.job, 0)
                    if not self.wait_for_exit(5):
                        raise TimeoutError("Browser processes did not exit")
                finally:
                    _winapi.CloseHandle(self.process)
        finally:
            _winapi.CloseHandle(self.job)
