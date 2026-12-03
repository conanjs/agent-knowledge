# T-76 natively on Windows: the S1 programs, the s1d size probe and S2 (s1b's modes) under a Job Object memory limit.
# Windows has no overcommit modes: every committed page counts against the commit limit (RAM plus page files).
# The commit counters are read before and after each probe, to see whether a refused request grew the page file.
$ErrorActionPreference = 'Continue'
$sec = $PSScriptRoot; $out = Join-Path $sec 'out_native_s1.txt'; $bin = Join-Path $sec 'bin'
$env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"
New-Item -ItemType Directory -Force $bin | Out-Null
function Commit { $c = (Get-Counter '\Memory\Commit Limit', '\Memory\Committed Bytes').CounterSamples
  "commit limit $([math]::Round($c[0].CookedValue / 1GB, 2)) GiB, committed $([math]::Round($c[1].CookedValue / 1GB, 2)) GiB, page file $((Get-CimInstance Win32_PageFileUsage | ForEach-Object { "$($_.AllocatedBaseSize) MB allocated" }) -join ', ')" }
function Run([string]$exe, [string[]]$a) {
  "--- $exe $($a -join ' ')"
  $o = & (Join-Path $bin "$exe.exe") @a 2>&1 | ForEach-Object { "$_" }
  $rc = $LASTEXITCODE
  "exit=$rc (0x$('{0:X8}' -f $rc))"
  $o | Where-Object { $_ -ne '' }
}
$log = @()
$log += "######## Windows 11 x64 native (Smart App Control off), $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz')"
$log += "$(rustc +1.100.0 -V); host $((rustc +1.100.0 -vV | Select-String '^host:').ToString())"
$os = Get-CimInstance Win32_OperatingSystem
$log += "RAM $([math]::Round($os.TotalVisibleMemorySize / 1MB, 2)) GiB; $(Commit)"
foreach ($f in 's1_alloc_limits', 's1c_alloc_limits', 's1d_alloc_sizes', 's1e_commit_probe', 's1w_job') {
  $b = rustc +1.100.0 --edition 2024 -O -o (Join-Path $bin "$f.exe") (Join-Path $sec "$f.rs") 2>&1 | Select-String '^error' -Context 0, 5
  if ($b) { $log += "build $f failed:"; $log += $b }
}
$log += '=== S1 allocation size limits'
$log += Run s1_alloc_limits with_capacity_max
$log += Run s1_alloc_limits catch_unwind_overflow
foreach ($m in 'with_capacity_1tib', 'with_capacity_2pow62', 'catch_unwind_2pow62', 'try_reserve_1tib', 'try_reserve_2pow62') { $log += Run s1c_alloc_limits $m }
$log += Run s1_alloc_limits capped
$log += '=== s1d try_reserve sizes (twice: a refused request may grow a system-managed page file)'
foreach ($i in 1, 2) { $log += Commit; $log += Run s1d_alloc_sizes @() }
$log += Commit
$log += '=== s1e: finer sizes between 32 GiB and 1 TiB, then one 32 GiB reservation held for 4 s while the counters are read'
$vol = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='C:'"
$log += "page file settings: automatic = $((Get-CimInstance Win32_ComputerSystem).AutomaticManagedPagefile); C: size $([math]::Round($vol.Size / 1GB)) GiB, free $([math]::Round($vol.FreeSpace / 1GB)) GiB"
$log += Run s1e_commit_probe (@('probe') + @(32, 40, 48, 56, 64, 72, 80, 96, 128, 256, 512) | ForEach-Object { "$_" })
$log += Commit
$p = Start-Process -FilePath (Join-Path $bin 's1e_commit_probe.exe') -ArgumentList 'hold', '32', '4' -NoNewWindow -PassThru -RedirectStandardOutput (Join-Path $sec 'hold.txt')
Start-Sleep -Milliseconds 2000
$log += "while holding 32 GiB: $(Commit)"
$p.WaitForExit(); $log += Get-Content (Join-Path $sec 'hold.txt'); $log += "after exit: $(Commit)"
$log += '######## S2 without a limit, then in a Job Object with ProcessMemoryLimit = 256 MiB'
foreach ($lim in 0, 256) { foreach ($m in 'try_reserve_claimed', 'try_reserve_claimed_bb', 'fill_claimed', 'fill_capped') { $log += Run s1w_job "$lim", $m } }
$log += "######## end $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz'); $(Commit)"
$log | Set-Content -Encoding utf8NoBOM $out
$log

