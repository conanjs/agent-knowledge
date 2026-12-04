param([string]$EvtName, [string]$SemName, [string]$MtxName)
$ErrorActionPreference = 'Stop'
"client pid=$PID parent=$((Get-CimInstance Win32_Process -Filter "ProcessId=$PID").ParentProcessId)"
$evt = [System.Threading.EventWaitHandle]::OpenExisting($EvtName)
$created = $true
$evt2 = [System.Threading.EventWaitHandle]::new($false, [System.Threading.EventResetMode]::ManualReset, $EvtName, [ref]$created)
"client: new EventWaitHandle(same name) createdNew=$created"
"client: Set -> $($evt.Set())"
$sem = [System.Threading.Semaphore]::OpenExisting($SemName)
"client: Release(2) -> previous count $($sem.Release(2))"
try { $sem.Release() | Out-Null; "client: third Release -> ok?!" } catch { "client: third Release -> $($_.Exception.GetBaseException().GetType().FullName)" }
$mtx = [System.Threading.Mutex]::OpenExisting($MtxName)
"client: Mutex.WaitOne(200) while the owner holds it -> $($mtx.WaitOne(200))"
