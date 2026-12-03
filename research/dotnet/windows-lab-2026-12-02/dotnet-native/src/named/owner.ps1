param([string]$Prefix)
$ErrorActionPreference = 'Stop'
$id = [guid]::NewGuid().ToString('N').Substring(0,8)
$evtName = "${Prefix}lab-evt-$id"; $semName = "${Prefix}lab-sem-$id"; $mtxName = "${Prefix}lab-mtx-$id"
$rt = [System.Runtime.InteropServices.RuntimeInformation]::FrameworkDescription
"owner pid=$PID runtime=$rt session=$((Get-Process -Id $PID).SessionId) prefix='$Prefix'"
$created = $false
$evt = [System.Threading.EventWaitHandle]::new($false, [System.Threading.EventResetMode]::AutoReset, $evtName, [ref]$created)
"owner: EventWaitHandle '$evtName' createdNew=$created"
$sem = [System.Threading.Semaphore]::new(0, 2, $semName, [ref]$created)
"owner: Semaphore(0,2) '$semName' createdNew=$created"
$mtx = [System.Threading.Mutex]::new($true, $mtxName, [ref]$created)
"owner: Mutex(initiallyOwned) '$mtxName' createdNew=$created"
$client = Join-Path $PSScriptRoot 'client.ps1'
$out = & pwsh -NoProfile -File $client $evtName $semName $mtxName 2>&1
$out | ForEach-Object { "  $_" }
"owner: event.WaitOne(0) after client Set -> $($evt.WaitOne(0))"
"owner: event.WaitOne(0) again -> $($evt.WaitOne(0))"
"owner: semaphore WaitOne(0) x3 -> $($sem.WaitOne(0)), $($sem.WaitOne(0)), $($sem.WaitOne(0))"
try { $x = [System.Threading.Semaphore]::new(0, 1, $evtName, [ref]$created); "owner: Semaphore with the event's name -> opened?!" } catch { "owner: Semaphore with the event's name -> $($_.Exception.GetBaseException().GetType().FullName)" }
$mtx.ReleaseMutex(); $evt.Dispose(); $sem.Dispose(); $mtx.Dispose()
try { [System.Threading.EventWaitHandle]::OpenExisting($evtName) | Out-Null; "owner: OpenExisting after all handles closed -> opened" } catch { "owner: OpenExisting after all handles closed -> $($_.Exception.GetBaseException().GetType().FullName)" }
