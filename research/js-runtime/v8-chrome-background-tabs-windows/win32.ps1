# win32.ps1: the Windows half of browser-run.mjs (tracker item T-53, Chrome background tabs on Windows).
# It replaces the macOS runner's screen-lock check and window placement with Win32 calls.
#
#   pwsh -NoProfile -File win32.ps1 state      one JSON line: session lock state, display state, idle time
#   pwsh -NoProfile -File win32.ps1 keepawake [-ParentPid N]  holds ES_CONTINUOUS|ES_SYSTEM_REQUIRED|ES_DISPLAY_REQUIRED
#                                              until process N exits (or, without N, until stdin closes)
#   pwsh -NoProfile -File win32.ps1 zorder     the first 12 visible top-level windows in z-order
#   pwsh -NoProfile -File win32.ps1 serve      JSON lines on stdin -> JSON lines on stdout (used by browser-run.mjs)
#   pwsh -NoProfile -File win32.ps1 cpucounter one JSON line: the Get-Counter reading below (T-189)
#
# serve commands: {"id":1,"cmd":"state"} | {"cmd":"find","title":"..."} | {"cmd":"topmost","hwnd":N,"on":true}
#   | {"cmd":"foreground","hwnd":N} | {"cmd":"win","hwnd":N} | {"cmd":"procinfo","pids":[...],"threads":false}
#   | {"cmd":"cpucounter"}
#   procinfo with "threads": true also reads, in each process, the thread named CrRendererMain (Chromium names its
#   threads with SetThreadDescription): base and current priority, relative priority, power throttling (T-189).
#   cpucounter: Get-Counter '\Processor(_Total)\% Processor Time' and '\Process(chrome*)\% Processor Time', two samples
#   1 s apart; "total" is the mean of the two _Total values, "chrome" the mean of the chrome.exe sums divided by the
#   number of logical processors (the share of the whole machine), with each sample kept (T-189).
# While serve runs it also holds the keep-awake state, so the display does not turn off during a run.
param([string]$Command = 'state', [int]$ParentPid = 0)
$ErrorActionPreference = 'Stop'

Add-Type -ReferencedAssemblies System.Windows.Forms, System.Windows.Forms.Primitives, System.ComponentModel.Primitives, System.Collections, System.Diagnostics.Process, System.Collections.NonGeneric, System.Runtime.InteropServices, System.Threading.Thread -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

public static class T53W {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct PPT { public uint Version; public uint ControlMask; public uint StateMask; }
  [StructLayout(LayoutKind.Sequential)] public struct LASTINPUTINFO { public uint cbSize; public uint dwTime; }
  delegate bool EnumProc(IntPtr h, IntPtr l);

  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint a, uint b, bool attach);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int idx);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder sb, int max);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder sb, int max);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] static extern IntPtr OpenInputDesktop(uint flags, bool inherit, uint access);
  [DllImport("user32.dll")] static extern bool CloseDesktop(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool GetUserObjectInformation(IntPtr h, int index, StringBuilder sb, int len, out int needed);
  [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LASTINPUTINFO p);
  [DllImport("user32.dll")] static extern IntPtr RegisterPowerSettingNotification(IntPtr h, ref Guid g, int flags);
  [DllImport("user32.dll")] static extern bool UnregisterPowerSettingNotification(IntPtr h);
  [DllImport("wtsapi32.dll")] static extern bool WTSQuerySessionInformationW(IntPtr server, int sessionId, int infoClass, out IntPtr buf, out int bytes);
  [DllImport("wtsapi32.dll")] static extern void WTSFreeMemory(IntPtr p);
  [DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);
  [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll")] static extern uint GetPriorityClass(IntPtr h);
  [DllImport("kernel32.dll")] static extern bool GetProcessInformation(IntPtr h, int cls, ref PPT info, int size);
  [DllImport("kernel32.dll")] static extern uint GetTickCount();

  static readonly IntPtr HWND_TOPMOST = new IntPtr(-1), HWND_NOTOPMOST = new IntPtr(-2);
  const uint SWP_NOSIZE = 0x1, SWP_NOMOVE = 0x2, SWP_NOACTIVATE = 0x10;

  public static string Text(IntPtr h) { var sb = new StringBuilder(512); GetWindowText(h, sb, 512); return sb.ToString(); }
  public static string Cls(IntPtr h) { var sb = new StringBuilder(256); GetClassName(h, sb, 256); return sb.ToString(); }

  // Visible top-level windows whose title contains the marker, in z-order (topmost first).
  public static List<long> Find(string marker) {
    var list = new List<long>();
    EnumWindows((h, l) => {
      if (IsWindowVisible(h) && Text(h).Contains(marker)) list.Add(h.ToInt64());
      return true;
    }, IntPtr.Zero);
    return list;
  }

  public static Dictionary<string, object> Win(long hv) {
    var h = new IntPtr(hv); RECT r; GetWindowRect(h, out r); uint pid; GetWindowThreadProcessId(h, out pid);
    return new Dictionary<string, object> {
      {"hwnd", hv}, {"title", Text(h)}, {"cls", Cls(h)}, {"pid", pid}, {"iconic", IsIconic(h)}, {"visible", IsWindowVisible(h)},
      {"topmost", (GetWindowLong(h, -20) & 0x8) != 0}, {"foreground", GetForegroundWindow() == h},
      {"rect", new int[] { r.L, r.T, r.R, r.B }} };
  }

  [DllImport("user32.dll")] static extern int GetWindowRgnBox(IntPtr h, out RECT r);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int attr, out int v, int size);
  // The first n visible top-level windows in z-order (topmost first), with the facts Chromium's occlusion check reads
  // (ui/gfx/win/hwnd_util.cc IsWindowVisibleAndFullyOpaque): extended style, window region type, cloaked, rectangle.
  public static List<Dictionary<string, object>> ZOrder(int n) {
    var list = new List<Dictionary<string, object>>();
    EnumWindows((h, l) => {
      if (!IsWindowVisible(h)) return true;
      RECT r, rb; GetWindowRect(h, out r); int cloaked; DwmGetWindowAttribute(h, 14 /* DWMWA_CLOAKED */, out cloaked, 4);
      int ex = GetWindowLong(h, -20);
      list.Add(new Dictionary<string, object> { {"hwnd", h.ToInt64()}, {"title", Text(h)}, {"cls", Cls(h)}, {"exStyle", ex.ToString("X")},
        {"topmost", (ex & 0x8) != 0}, {"iconic", IsIconic(h)}, {"rgn", GetWindowRgnBox(h, out rb)}, {"cloaked", cloaked}, {"rect", new int[] { r.L, r.T, r.R, r.B }} });
      return list.Count < n;
    }, IntPtr.Zero);
    return list;
  }

  public static bool Topmost(long hv, bool on) {
    return SetWindowPos(new IntPtr(hv), on ? HWND_TOPMOST : HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
  }

  // Gives a window the keyboard focus. SetForegroundWindow alone is refused when another process owns the foreground,
  // so the helper's thread attaches to the foreground window's input queue first (a documented condition: the caller
  // shares input state with the foreground thread).
  public static bool Foreground(long hv) {
    var h = new IntPtr(hv);
    if (IsIconic(h)) ShowWindow(h, 9);            // SW_RESTORE
    IntPtr fg = GetForegroundWindow(); uint p;
    uint fgThread = fg == IntPtr.Zero ? 0 : GetWindowThreadProcessId(fg, out p);
    uint me = GetCurrentThreadId();
    bool attached = fgThread != 0 && fgThread != me && AttachThreadInput(me, fgThread, true);
    BringWindowToTop(h); SetForegroundWindow(h);
    if (attached) AttachThreadInput(me, fgThread, false);
    return GetForegroundWindow() == h;
  }

  class PowerWin : NativeWindow {
    public int State = -1;
    public PowerWin() { CreateHandle(new CreateParams()); }
    protected override void WndProc(ref Message m) {
      // WM_POWERBROADCAST (0x218) with PBT_POWERSETTINGCHANGE (0x8013): POWERBROADCAST_SETTING = GUID, DWORD length, data
      if (m.Msg == 0x218 && m.WParam.ToInt64() == 0x8013) State = Marshal.ReadInt32(m.LParam, 20);
      base.WndProc(ref m);
    }
  }

  // GUID_CONSOLE_DISPLAY_STATE: 0 = off, 1 = on, 2 = dimmed. The system sends the current value right after
  // registration; -1 means no notification arrived within the wait.
  public static int DisplayState(int waitMs) {
    var g = new Guid("6FE69556-704A-47A0-8F24-C28D936FDA47");
    var w = new PowerWin();
    IntPtr reg = RegisterPowerSettingNotification(w.Handle, ref g, 0);
    uint t0 = GetTickCount();
    while (w.State == -1 && GetTickCount() - t0 < waitMs) { Application.DoEvents(); System.Threading.Thread.Sleep(10); }
    if (reg != IntPtr.Zero) UnregisterPowerSettingNotification(reg);
    int s = w.State; w.DestroyHandle(); return s;
  }

  public static Dictionary<string, object> State() {
    var d = new Dictionary<string, object>();
    // 1. The input desktop: "Default" while the user's desktop takes input; on the lock screen or the secure desktop
    //    it is "Winlogon", which a normal process cannot open (OpenInputDesktop fails).
    IntPtr desk = OpenInputDesktop(0, false, 0x0001 /* DESKTOP_READOBJECTS */);
    if (desk == IntPtr.Zero) { d["inputDesktop"] = null; d["inputDesktopError"] = Marshal.GetLastWin32Error(); }
    else { var sb = new StringBuilder(256); int n; GetUserObjectInformation(desk, 2 /* UOI_NAME */, sb, 512, out n); d["inputDesktop"] = sb.ToString(); CloseDesktop(desk); }
    // 2. WTSSessionInfoEx (25) for this session: SessionState (0 = WTSActive) and SessionFlags (0 = locked, 1 = unlocked).
    IntPtr buf; int bytes;
    if (WTSQuerySessionInformationW(IntPtr.Zero, -1, 25, out buf, out bytes)) {
      // WTSINFOEXW { DWORD Level; union (8-byte aligned) { WTSINFOEX_LEVEL1_W } }: SessionId at 8, SessionState at 12, SessionFlags at 16
      d["wtsLevel"] = Marshal.ReadInt32(buf, 0); d["wtsSessionId"] = Marshal.ReadInt32(buf, 8);
      d["wtsSessionState"] = Marshal.ReadInt32(buf, 12); d["wtsSessionFlags"] = Marshal.ReadInt32(buf, 16);
      WTSFreeMemory(buf);
    } else d["wtsError"] = Marshal.GetLastWin32Error();
    d["processSessionId"] = System.Diagnostics.Process.GetCurrentProcess().SessionId;
    // 3. LogonUI.exe runs while the lock screen or the sign-in screen is shown.
    d["logonUI"] = System.Diagnostics.Process.GetProcessesByName("LogonUI").Length > 0;
    // 4. Display power state and the seconds since the last keyboard or mouse input.
    d["display"] = DisplayState(1500);
    var li = new LASTINPUTINFO(); li.cbSize = (uint)Marshal.SizeOf(li); GetLastInputInfo(ref li);
    d["idleSec"] = (GetTickCount() - li.dwTime) / 1000.0;
    IntPtr fg = GetForegroundWindow(); d["foregroundTitle"] = fg == IntPtr.Zero ? null : Text(fg); d["foregroundClass"] = fg == IntPtr.Zero ? null : Cls(fg);
    bool locked = !"Default".Equals(d["inputDesktop"]) || (d.ContainsKey("wtsSessionFlags") && (int)d["wtsSessionFlags"] == 0) || (bool)d["logonUI"];
    d["locked"] = locked;
    d["displayOn"] = (int)d["display"] != 0;        // 1 on, 2 dimmed; -1 unknown is treated as on but recorded
    d["ok"] = !locked && (int)d["display"] != 0 && (!d.ContainsKey("wtsSessionState") || (int)d["wtsSessionState"] == 0);
    return d;
  }

  [DllImport("kernel32.dll")] static extern IntPtr OpenThread(uint access, bool inherit, uint tid);
  [DllImport("kernel32.dll")] static extern int GetThreadPriority(IntPtr h);
  [DllImport("kernel32.dll")] static extern int GetThreadDescription(IntPtr h, out IntPtr desc);
  [DllImport("kernel32.dll")] static extern IntPtr LocalFree(IntPtr p);
  [DllImport("kernel32.dll")] static extern bool GetThreadInformation(IntPtr h, int cls, ref PPT info, int size);

  // T-189: the renderer's main thread (the thread Chromium names CrRendererMain), which runs the page's JavaScript.
  // base: the thread's base priority (process class plus relative priority, e.g. 4 + 1 = 5 for THREAD_PRIORITY_ABOVE_NORMAL
  // in an IDLE_PRIORITY_CLASS process); current: its current (possibly boosted) priority; rel: GetThreadPriority;
  // ecoQoS: the thread's own power throttling setting (ThreadPowerThrottling = 3; "default" = ControlMask 0, the system
  // decides, which is what Chromium sets for its kDefault and kPresentation thread types).
  public static Dictionary<string, object> MainThread(long pid) {
    System.Diagnostics.ProcessThreadCollection threads;
    try { threads = System.Diagnostics.Process.GetProcessById((int)pid).Threads; }
    catch (Exception e) { return new Dictionary<string, object> { {"error", e.Message} }; }
    int seen = 0, opened = 0;
    foreach (System.Diagnostics.ProcessThread t in threads) {
      seen++;
      IntPtr h = OpenThread(0x0840 /* THREAD_QUERY_LIMITED_INFORMATION | THREAD_QUERY_INFORMATION */, false, (uint)t.Id);
      if (h == IntPtr.Zero) h = OpenThread(0x0800, false, (uint)t.Id);
      if (h == IntPtr.Zero) continue;
      opened++;
      string name = null; IntPtr p;
      if (GetThreadDescription(h, out p) >= 0 && p != IntPtr.Zero) { name = Marshal.PtrToStringUni(p); LocalFree(p); }
      if (name != "CrRendererMain") { CloseHandle(h); continue; }
      var d = new Dictionary<string, object> { {"tid", t.Id}, {"name", name}, {"rel", GetThreadPriority(h)} };
      try { d["base"] = t.BasePriority; d["current"] = t.CurrentPriority; } catch (Exception e) { d["priorityError"] = e.Message; }
      var tpt = new PPT { Version = 1 };
      if (GetThreadInformation(h, 3 /* ThreadPowerThrottling */, ref tpt, Marshal.SizeOf(tpt))) {
        d["throttleControl"] = tpt.ControlMask; d["throttleState"] = tpt.StateMask;
        d["ecoQoS"] = (tpt.ControlMask & 1) != 0 ? ((tpt.StateMask & 1) != 0 ? "on" : "off") : "default";
      } else d["throttleError"] = Marshal.GetLastWin32Error();
      CloseHandle(h); return d;
    }
    return new Dictionary<string, object> { {"error", "no CrRendererMain thread"}, {"threads", seen}, {"opened", opened} };
  }

  // Priority class (0x40 IDLE, 0x4000 BELOW_NORMAL, 0x20 NORMAL, 0x8000 ABOVE_NORMAL, 0x80 HIGH) and the EcoQoS state
  // (PROCESS_POWER_THROTTLING_EXECUTION_SPEED in ControlMask and StateMask) of each process id; with threads, also the
  // main thread of each process (MainThread above; the browser process has none, which its entry then says).
  public static List<Dictionary<string, object>> ProcInfo(long[] pids) { return ProcInfo(pids, false); }
  public static List<Dictionary<string, object>> ProcInfo(long[] pids, bool threads) {
    var list = new List<Dictionary<string, object>>();
    foreach (var pid in pids) {
      var d = new Dictionary<string, object> { {"pid", pid} };
      IntPtr h = OpenProcess(0x1000 /* PROCESS_QUERY_LIMITED_INFORMATION */, false, (uint)pid);
      if (h == IntPtr.Zero) { d["error"] = Marshal.GetLastWin32Error(); list.Add(d); continue; }
      uint pc = GetPriorityClass(h); d["priorityClass"] = pc;
      d["priority"] = pc == 0x40 ? "Idle" : pc == 0x4000 ? "BelowNormal" : pc == 0x20 ? "Normal" : pc == 0x8000 ? "AboveNormal" : pc == 0x80 ? "High" : pc.ToString();
      var ppt = new PPT { Version = 1 };
      if (GetProcessInformation(h, 4 /* ProcessPowerThrottling */, ref ppt, Marshal.SizeOf(ppt))) {
        d["throttleControl"] = ppt.ControlMask; d["throttleState"] = ppt.StateMask;
        d["ecoQoS"] = (ppt.ControlMask & 1) != 0 ? ((ppt.StateMask & 1) != 0 ? "on" : "off") : "default";
      } else d["throttleError"] = Marshal.GetLastWin32Error();
      CloseHandle(h);
      if (threads) d["main"] = MainThread(pid);
      list.Add(d);
    }
    return list;
  }
}
'@

function Out-Json($o) { [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress -Depth 6)); [Console]::Out.Flush() }
# T-189: whole-machine CPU use and the chrome.exe share, 2 samples 1 s apart (the CPU gate of browser-run.mjs --gate)
function Get-CpuCounter {
  $n = [Environment]::ProcessorCount
  $s = @(Get-Counter -Counter '\Processor(_Total)\% Processor Time', '\Process(chrome*)\% Processor Time' -SampleInterval 1 -MaxSamples 2 -ErrorAction SilentlyContinue)
  $samples = @($s | ForEach-Object {
    $cs = $_.CounterSamples
    $tot = ($cs | Where-Object { $_.Path -like '*\processor(_total)\*' } | Select-Object -First 1).CookedValue
    $chr = ($cs | Where-Object { $_.Path -like '*\process(chrome*' } | Measure-Object -Property CookedValue -Sum).Sum
    [ordered]@{ at = $_.Timestamp.ToString('o'); total = [math]::Round([double]$tot, 1); chrome = [math]::Round([double]$chr / $n, 1)
      chromeInstances = @($cs | Where-Object { $_.Path -like '*\process(chrome*' }).Count }
  })
  if (-not $samples.Count) { return [ordered]@{ error = 'no Get-Counter samples' } }
  $avg = { param($k) ($samples | ForEach-Object { [double]$_[$k] } | Measure-Object -Average).Average }
  [ordered]@{ total = [math]::Round((& $avg total), 1); chrome = [math]::Round((& $avg chrome), 1); logical = $n; samples = $samples }
}
$KEEP = [uint32]2147483651   # ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED

switch ($Command) {
  'state' { Out-Json ([T53W]::State()) }
  'zorder' { Out-Json ([T53W]::ZOrder(12)) }
  'cpucounter' { Out-Json (Get-CpuCounter) }
  'keepawake' {
    $prev = [T53W]::SetThreadExecutionState($KEEP)
    Out-Json @{ keepawake = $true; previous = $prev; pid = $PID; parent = $ParentPid }
    if ($ParentPid -gt 0) { while (Get-Process -Id $ParentPid -ErrorAction SilentlyContinue) { Start-Sleep -Seconds 5 } }
    else { while ($null -ne [Console]::In.ReadLine()) { } }   # hold until stdin closes or the process is stopped
    [void][T53W]::SetThreadExecutionState([uint32]2147483648)
  }
  'serve' {
    [void][T53W]::SetThreadExecutionState($KEEP)
    Out-Json @{ ready = $true; pid = $PID }
    while ($null -ne ($line = [Console]::In.ReadLine())) {
      if (-not $line.Trim()) { continue }
      $req = $line | ConvertFrom-Json
      try {
        $res = switch ($req.cmd) {
          'state' { [T53W]::State() }
          'find' { , ([T53W]::Find([string]$req.title)) }
          'win' { [T53W]::Win([long]$req.hwnd) }
          'topmost' { [T53W]::Topmost([long]$req.hwnd, [bool]$req.on) }
          'foreground' { [T53W]::Foreground([long]$req.hwnd) }
          'procinfo' { , ([T53W]::ProcInfo([long[]]@($req.pids), [bool]$req.threads)) }
          'zorder' { , ([T53W]::ZOrder([int]$req.n)) }
          'cpucounter' { Get-CpuCounter }
          default { throw "unknown cmd $($req.cmd)" }
        }
        Out-Json @{ id = $req.id; ok = $true; result = $res }
      } catch { Out-Json @{ id = $req.id; ok = $false; error = "$_" } }
    }
    [void][T53W]::SetThreadExecutionState([uint32]2147483648)
  }
  default { throw "unknown command $Command" }
}
