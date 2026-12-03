param(
  [Parameter(Mandatory)][string]$Label,
  [Parameter(Mandatory)][string]$Exe,
  [string[]]$ExeArgs = @(),
  [hashtable]$Env = @{},
  [string]$WorkDir = 'D:\Company\labs-windows\bun\crash\wd'
)
# Starts one crashing process, watches for a powershell.exe child (Bun's crash-report uploader)
# and stops it at once, so no report reaches bun.report. Prints one result line.
$saved = @{}
foreach ($k in $Env.Keys) { $saved[$k] = [Environment]::GetEnvironmentVariable($k); [Environment]::SetEnvironmentVariable($k, $Env[$k]) }
try {
  $p = Start-Process -FilePath $Exe -ArgumentList $ExeArgs -WorkingDirectory $WorkDir -NoNewWindow -PassThru `
        -RedirectStandardOutput "$WorkDir\..\last-out.txt" -RedirectStandardError "$WorkDir\..\last-err.txt"
  $seen = $null
  $sw = [Diagnostics.Stopwatch]::StartNew()
  while ($sw.ElapsedMilliseconds -lt 8000) {
    $kids = Get-CimInstance Win32_Process -Filter "ParentProcessId=$($p.Id)" -ErrorAction SilentlyContinue
    foreach ($k in $kids) {
      if ($k.Name -ieq 'powershell.exe') {
        if (-not $Env.ContainsKey('BUN_CRASH_REPORT_URL')) { Stop-Process -Id $k.ProcessId -Force -ErrorAction SilentlyContinue }
        $seen = $k.CommandLine -replace "https://bun\.report/[^'/]+/[^'/]+", 'https://bun.report/<ver>/<trace>'
      }
    }
    if ($seen -and -not $Env.ContainsKey('BUN_CRASH_REPORT_URL')) { break }
    if ($p.HasExited -and $sw.ElapsedMilliseconds -gt 3000) { break }
    Start-Sleep -Milliseconds 30
  }
  $p.WaitForExit(10000) | Out-Null
  $err = Get-Content "$WorkDir\..\last-err.txt" -Raw -ErrorAction SilentlyContinue
  $panic = if ($err -match 'panic\([^)]*\): [^\r\n]+') { $Matches[0] } else { '(no panic line)' }
  "{0} | exit={1} | {2} | uploader={3}" -f $Label, $p.ExitCode, $panic, ($(if ($seen) { $seen } else { 'none' }))
} finally {
  foreach ($k in $saved.Keys) { [Environment]::SetEnvironmentVariable($k, $saved[$k]) }
}
