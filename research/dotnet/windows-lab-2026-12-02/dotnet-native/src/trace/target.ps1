# Trace target: two runspaces deadlocked on two Monitor locks, one runspace in a hot loop, main thread sleeping.
$shared = [hashtable]::Synchronized(@{ A = [object]::new(); B = [object]::new() })
function Start-Worker([scriptblock]$Body) {
  $ps = [powershell]::Create(); $null = $ps.AddScript($Body).AddArgument($shared); $null = $ps.BeginInvoke(); $ps
}
$w1 = Start-Worker { param($s) [System.Threading.Monitor]::Enter($s.A); Start-Sleep -Milliseconds 300; [System.Threading.Monitor]::Enter($s.B) }
$w2 = Start-Worker { param($s) [System.Threading.Monitor]::Enter($s.B); Start-Sleep -Milliseconds 300; [System.Threading.Monitor]::Enter($s.A) }
$w3 = Start-Worker { param($s) $x = 0; while ($true) { $x++ } }
"target pid=$PID ready" | Set-Content (Join-Path $args[0] 'target.ready')
Start-Sleep -Seconds 600
