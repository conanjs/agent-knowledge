# thread-sampler.ps1 (tracker T-168, the rest; 2026-12-03): samples the CPU time of every thread of the browser processes started
# from one folder (the WebKit build's webkit-2311 folder by default), to tell which process and which thread did the work in the
# WebKit cases of windows/RESULTS.md §9.5. No elevation: .NET System.Diagnostics.Process and ProcessThread read the user's own
# processes (ProcessThread.TotalProcessorTime = user + kernel time of the thread). A profiling aid, not a timing run: the
# sampler itself costs CPU (one snapshot of the process list per sample).
#   pwsh -NoProfile -File windows/tools/thread-sampler.ps1 -ExeDir <folder> -Names Playwright,WebKitWebProcess,WebKitNetworkProcess,WebKitGPUProcess
#        -Out <file.jsonl> -StopFile <path> [-IntervalMs 100] [-MaxSeconds 300]
# Output (JSON lines): {"kind":"sampler-start",…}; per new thread {"kind":"thread","pid","proc","tid","name","startedMs"} (name from
# GetThreadDescription, empty when the thread has none); per sample {"kind":"s","t":<Unix ms>,"p":[{"pid","proc","cpu":<process ms>,
# "th":[[tid,<thread ms>],…]}]} (threads with any CPU time only); at the end {"kind":"sampler-summary",…}: per process and thread
# the CPU time used between the first and the last sample, and the busiest 100 ms step of each thread.
# The sampler stops when -StopFile exists or after -MaxSeconds.
param(
  [string]$ExeDir = '',
  [string[]]$Names = @('Playwright', 'WebKitWebProcess', 'WebKitNetworkProcess', 'WebKitGPUProcess'),
  [Parameter(Mandatory)][string]$Out,
  [Parameter(Mandatory)][string]$StopFile,
  [int]$IntervalMs = 100,
  [int]$MaxSeconds = 300
)
$ErrorActionPreference = 'Stop'
$Names = $Names -split ','
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class LabThreadName {
  [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenThread(uint access, bool inherit, uint tid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll")] static extern int GetThreadDescription(IntPtr h, out IntPtr desc);
  [DllImport("kernel32.dll")] static extern IntPtr LocalFree(IntPtr p);
  public static string Get(int tid) {
    IntPtr h = OpenThread(0x1000 /* THREAD_QUERY_LIMITED_INFORMATION */, false, (uint)tid);
    if (h == IntPtr.Zero) return null;
    try { IntPtr p; if (GetThreadDescription(h, out p) < 0) return null; string s = Marshal.PtrToStringUni(p); LocalFree(p); return s; }
    finally { CloseHandle(h); }
  }
}
'@
$w = [IO.StreamWriter]::new($Out, $false, [Text.UTF8Encoding]::new($false))
$w.AutoFlush = $true
$w.WriteLine((@{ kind = 'sampler-start'; exeDir = $ExeDir; names = $Names; intervalMs = $IntervalMs; t = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds(); pid = $PID } | ConvertTo-Json -Compress))
$seen = @{}; $first = @{}; $last = @{}; $prev = @{}; $peak = @{}; $procFirst = @{}; $procLast = @{}; $info = @{}; $tnames = @{}
$sw = [Diagnostics.Stopwatch]::StartNew(); $samples = 0
while (-not (Test-Path $StopFile) -and $sw.Elapsed.TotalSeconds -lt $MaxSeconds) {
  $t = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  $plist = [Collections.Generic.List[object]]::new()
  foreach ($p in [Diagnostics.Process]::GetProcesses()) {
    if ($Names -notcontains $p.ProcessName) { $p.Dispose(); continue }
    try {
      if ($ExeDir -and -not $p.Path.StartsWith($ExeDir, [StringComparison]::OrdinalIgnoreCase)) { continue }
      $pk = "$($p.Id)"; $pcpu = [math]::Round($p.TotalProcessorTime.TotalMilliseconds, 1)
      if (-not $procFirst.ContainsKey($pk)) { $procFirst[$pk] = $pcpu; $info[$pk] = $p.ProcessName }
      $procLast[$pk] = $pcpu
      $th = [Collections.Generic.List[object]]::new()
      foreach ($x in $p.Threads) {
        try {
          $k = "$($p.Id):$($x.Id)"; $ms = [math]::Round($x.TotalProcessorTime.TotalMilliseconds, 1)
          if (-not $seen.ContainsKey($k)) {
            $seen[$k] = $true; $first[$k] = $ms
            $st = try { [math]::Round(($x.StartTime.ToUniversalTime() - [DateTime]::UnixEpoch).TotalMilliseconds) } catch { $null }
            $tname = [LabThreadName]::Get($x.Id); $tnames[$k] = $tname
            $w.WriteLine((@{ kind = 'thread'; pid = $p.Id; proc = $p.ProcessName; tid = $x.Id; name = $tname; startedMs = $st } | ConvertTo-Json -Compress))
          }
          if ($prev.ContainsKey($k)) { $d = $ms - $prev[$k]; if (-not $peak.ContainsKey($k) -or $d -gt $peak[$k]) { $peak[$k] = $d } }
          $prev[$k] = $ms; $last[$k] = $ms
          if ($ms -gt 0) { $th.Add(@($x.Id, $ms)) }
        } catch { }
      }
      $plist.Add(@{ pid = $p.Id; proc = $p.ProcessName; cpu = $pcpu; th = $th })
    } catch { } finally { $p.Dispose() }
  }
  if ($plist.Count) { $w.WriteLine((@{ kind = 's'; t = $t; p = $plist } | ConvertTo-Json -Compress -Depth 5)); $samples++ }
  $rest = $IntervalMs - ([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() - $t)
  if ($rest -gt 0) { Start-Sleep -Milliseconds $rest }
}
# summary: CPU used between each thread's first and last sample (busiest first), per process the same. Thread names come from
# memory ($tnames, not $names: PowerShell names are case-insensitive and $Names is the parameter): the output file is still open for writing here, so it cannot be read back (the first smoke run lost its summary).
# Windows counts thread CPU time in clock ticks (15.6 ms on this machine), so per-sample thread values are multiples of that.
try {
  $threads = foreach ($k in $last.Keys) { $d = $last[$k] - $first[$k]; if ($d -gt 0) { [pscustomobject][ordered]@{ thread = $k; proc = $info[($k -split ':')[0]]; name = $tnames[$k]; cpuMs = [math]::Round($d, 1); peakStepMs = [math]::Round([double]$peak[$k], 1) } } }
  $procs = foreach ($k in $procLast.Keys) { [pscustomobject][ordered]@{ pid = [int]$k; proc = $info[$k]; cpuMs = [math]::Round($procLast[$k] - $procFirst[$k], 1) } }
  $w.WriteLine(([ordered]@{ kind = 'sampler-summary'; samples = $samples; seconds = [math]::Round($sw.Elapsed.TotalSeconds, 1); stoppedBy = $(if (Test-Path $StopFile) { 'stop file' } else { 'max seconds' });
    processes = @($procs | Sort-Object cpuMs -Descending); threads = @($threads | Sort-Object cpuMs -Descending | Select-Object -First 15) } | ConvertTo-Json -Compress -Depth 5))
} catch { $w.WriteLine((@{ kind = 'sampler-error'; error = "$_" } | ConvertTo-Json -Compress)) }
finally { $w.Close() }
