#Requires -Version 7.0
<#
.SYNOPSIS
  Native Windows run of the HttpClient slow-DNS probe (research/dotnet/httpclient-dns-lab, tracker T-171).

.DESCRIPTION
  Needs an elevated PowerShell 7 (pwsh) for the three DNS Client cmdlets that change state:
  Add-DnsClientNrptRule, Remove-DnsClientNrptRule and Clear-DnsClientCache. Nothing else on the host
  is changed: no interface DNS setting, no other network setting.

  1. Records Get-DnsClientNrptRule and Get-DnsClientNrptPolicy; stops if a .lab.test rule already exists.
  2. Adds one Name Resolution Policy Table (NRPT) rule: namespace .lab.test -> the lab DNS server
     (a loopback address), and clears the DNS Client cache.
  3. Starts dnsd and the two web servers on loopback addresses, checks that the system resolver
     reaches dnsd (check.lab.test), then runs the probe for -Passes passes: the default scenarios,
     pending-infinite, and dns-direct, clearing the DNS Client cache before each probe run.
  4. In finally: stops the servers, removes exactly the rule it added, clears the cache, and records
     Get-DnsClientNrptRule again.

  Everything goes to run-native-<time>.log in the lab folder; each probe run also goes to out\.
  -DryRun skips the NRPT rule and the cache flushes, so the rest can be tested without admin rights
  (the lab names then do not resolve).

  Build the programs first, without elevation (bin\dnsd, bin\web, bin\dnsprobe under -Lab):
    dotnet build src\dnsd.cs -c Release -o <Lab>\bin\dnsd   (likewise web.cs and dnsprobe.cs)
#>
[CmdletBinding()]
param(
    [int]$Passes = 2,
    [string]$Lab = $PSScriptRoot,
    [string]$Dotnet = (Join-Path $env:LOCALAPPDATA 'Microsoft\dotnet\dotnet.exe'),
    [string]$DnsIp = '127.203.21.53',
    [string]$Web1Ip = '127.203.21.11',
    [string]$Web2Ip = '127.203.21.12',
    [int]$ProbeTimeoutSec = 300,
    [switch]$DryRun
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$suffix = if ($DryRun) { '-dryrun' } else { '' }
$out = Join-Path $Lab "out$suffix"
New-Item -ItemType Directory -Force $out | Out-Null
$log = Join-Path $Lab "run-native-$stamp$suffix.log"
$ruleFile = Join-Path $Lab 'nrpt-rule-added.txt'

function Hide-Profile([string]$s) {
    # Keep personal folder names out of the log, which may be committed.
    $s.Replace($env:LOCALAPPDATA, '%LOCALAPPDATA%').Replace($env:USERPROFILE, '%USERPROFILE%')
}
function Write-Log([string]$s) {
    $line = Hide-Profile "$(Get-Date -Format 'HH:mm:ss') $s"
    Add-Content -Path $log -Value $line -Encoding utf8
    Write-Host $line
}
function Write-Block([string]$title, $obj) {
    Write-Log "--- $title"
    $text = if ($null -eq $obj -or @($obj).Count -eq 0) { '(none)' } else { ($obj | Format-List | Out-String -Width 200).Trim() }
    $text = Hide-Profile $text
    Add-Content -Path $log -Value $text -Encoding utf8
    Write-Host $text
}
$ctl = [System.Net.Http.HttpClient]::new([System.Net.Http.SocketsHttpHandler]@{ UseProxy = $false })
$ctl.Timeout = [TimeSpan]::FromSeconds(5)
function Get-Url([string]$url) { $ctl.GetStringAsync($url).GetAwaiter().GetResult().Trim() }
function Wait-Url([string]$url) {
    for ($i = 0; $i -lt 30; $i++) {
        try { return Get-Url $url } catch { Start-Sleep -Seconds 1 }
    }
    throw "No answer from $url after 30 tries"
}
function Get-LabRules { @(Get-DnsClientNrptRule | Where-Object { @($_.Namespace) -contains '.lab.test' -or @($_.Namespace) -contains 'lab.test' }) }
function Start-LabServer([string]$name, [string]$dll, [hashtable]$vars) {
    foreach ($k in $vars.Keys) { Set-Item -Path "env:$k" -Value $vars[$k] }
    try {
        $p = Start-Process -FilePath $Dotnet -ArgumentList "`"$dll`"" -NoNewWindow -PassThru `
            -RedirectStandardOutput (Join-Path $out "$name-windows-$stamp.log") -RedirectStandardError (Join-Path $out "$name-windows-$stamp.err")
    }
    finally { foreach ($k in $vars.Keys) { Remove-Item -Path "env:$k" -ErrorAction SilentlyContinue } }
    Write-Log "started $name (pid $($p.Id))"
    $p
}
function Show-LabCache([string]$when) {
    # Only the lab's own names, never the rest of the host's cache.
    # MSFT_DNSClientCache properties: Entry, Name, Type (1 = A, 28 = AAAA), Status, Section, TimeToLive, Data.
    $entries = @(Get-DnsClientCache | Where-Object { $_.Entry -like '*lab.test' } |
        Select-Object Entry, Name, Type, Status, Section, TimeToLive, Data)
    Write-Log "DNS Client cache entries for *lab.test $when`: $($entries.Count)"
    foreach ($e in $entries) { Write-Log "  $($e.Entry) name=$($e.Name) type=$($e.Type) status=$($e.Status) section=$($e.Section) ttl=$($e.TimeToLive) data=$($e.Data)" }
}
function Test-Dnsd([string]$when) {
    # A direct query (not through the DNS Client service): is dnsd still answering UDP?
    try { $r = (Resolve-DnsName check.lab.test -Server $DnsIp -DnsOnly -Type A -QuickTimeout -ErrorAction Stop).IPAddress -join ','; Write-Log "dnsd direct check $when`: answered $r" }
    catch { Write-Log "dnsd direct check $when`: NO ANSWER ($($_.Exception.Message))" }
}
function Invoke-Probe([string]$file, [string[]]$scenarioArgs, [hashtable]$vars = @{}) {
    if (-not $DryRun) { Clear-DnsClientCache; Write-Log 'Clear-DnsClientCache' }
    $path = Join-Path $out $file
    foreach ($k in $vars.Keys) { Set-Item -Path "env:$k" -Value $vars[$k] }
    try {
        $argList = @("`"$(Join-Path $Lab 'bin\dnsprobe\dnsprobe.dll')`"") + $scenarioArgs
        Write-Log "=== probe $($scenarioArgs -join ' ') -> out$suffix\$file $(($vars.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" }) -join ' ')"
        $p = Start-Process -FilePath $Dotnet -ArgumentList $argList -NoNewWindow -PassThru `
            -RedirectStandardOutput $path -RedirectStandardError "$path.err"
        if (-not $p.WaitForExit($ProbeTimeoutSec * 1000)) {
            Stop-Process -Id $p.Id -Force
            Write-Log "probe still running after $ProbeTimeoutSec s: stopped"
        }
    }
    finally { foreach ($k in $vars.Keys) { Remove-Item -Path "env:$k" -ErrorAction SilentlyContinue } }
    Get-Content -Path $path | ForEach-Object { Write-Log "  | $_" }
    if ((Test-Path "$path.err") -and (Get-Item "$path.err").Length -gt 0) {
        Get-Content -Path "$path.err" | ForEach-Object { Write-Log "  ! $_" }
    }
    elseif (Test-Path "$path.err") { Remove-Item "$path.err" }
    Show-LabCache "after this probe run"
    Test-Dnsd "after this probe run"
}

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole(
    [Security.Principal.WindowsBuiltInRole]::Administrator)
Write-Log "run-native-elevated.ps1: elevated=$isAdmin DryRun=$DryRun Passes=$Passes lab DNS $DnsIp web1 $Web1Ip web2 $Web2Ip"
Write-Log "OS: $([System.Environment]::OSVersion.VersionString); PowerShell $($PSVersionTable.PSVersion)"
if (-not $isAdmin -and -not $DryRun) { throw 'Run this script from an elevated PowerShell 7, or with -DryRun to test it without the NRPT rule.' }
foreach ($f in @($Dotnet) + @('dnsd', 'web', 'dnsprobe' | ForEach-Object { Join-Path $Lab "bin\$_\$_.dll" })) {
    if (-not (Test-Path $f)) { throw "Missing $f (build the programs first)" }
}
Write-Log "dotnet: $Dotnet; runtimes: $((& $Dotnet --list-runtimes) -join ' | ')"
$busy = @(Get-NetUDPEndpoint -LocalPort 53 -ErrorAction SilentlyContinue | Where-Object LocalAddress -eq $DnsIp)
if ($busy.Count -gt 0) { throw "UDP $DnsIp`:53 is already in use (pid $($busy[0].OwningProcess))" }
Write-Log "UDP port 53 listeners before: $((Get-NetUDPEndpoint -LocalPort 53 -ErrorAction SilentlyContinue | ForEach-Object { "$($_.LocalAddress) pid $($_.OwningProcess)" }) -join '; ')"
$dnscacheValues = (Get-Item 'HKLM:\SYSTEM\CurrentControlSet\Services\Dnscache\Parameters' -ErrorAction SilentlyContinue).Property
Write-Log "Dnscache\Parameters values present (defaults apply to the others): $($dnscacheValues -join ', ')"

Write-Block 'Get-DnsClientNrptRule before' @(Get-DnsClientNrptRule)
Write-Block 'Get-DnsClientNrptPolicy before' @(Get-DnsClientNrptPolicy)
$existing = @(Get-LabRules)
if ($existing.Count -gt 0) { throw "An NRPT rule for .lab.test already exists ($(($existing | ForEach-Object { $_.Name }) -join ', ')); stopping without changes." }
$namesBefore = @(Get-DnsClientNrptRule | ForEach-Object { $_.Name })

$ruleName = $null
$servers = @()
try {
    if ($DryRun) {
        Write-Log 'DryRun: no NRPT rule added, DNS Client cache not cleared'
    }
    else {
        $rule = Add-DnsClientNrptRule -Namespace '.lab.test' -NameServers $DnsIp -Comment 'T-171 lab run, removed by the same script' -PassThru
        $ruleName = $rule.Name
        Set-Content -Path $ruleFile -Value $ruleName
        Write-Block "Added NRPT rule $ruleName" $rule
        Write-Block 'Get-DnsClientNrptPolicy after the add' @(Get-DnsClientNrptPolicy)
        Clear-DnsClientCache
        Write-Log 'Clear-DnsClientCache'
    }

    $servers += Start-LabServer 'dnsd' (Join-Path $Lab 'bin\dnsd\dnsd.dll') @{ DNSD_BIND = $DnsIp }
    $servers += Start-LabServer 'web1' (Join-Path $Lab 'bin\web\web.dll') @{ SERVER_NAME = 'web1'; BIND_IP = $Web1Ip }
    $servers += Start-LabServer 'web2' (Join-Path $Lab 'bin\web\web.dll') @{ SERVER_NAME = 'web2'; BIND_IP = $Web2Ip }
    Write-Log "dnsd: $(Wait-Url "http://$DnsIp`:8053/stats")"
    Write-Log "web1: $(Wait-Url "http://$Web1Ip`:8080/stats")"
    Write-Log "web2: $(Wait-Url "http://$Web2Ip`:8080/stats")"

    # Preflight: does the system resolver reach dnsd for .lab.test?
    Write-Log "dnsd: $(Get-Url "http://$DnsIp`:8053/set?name=check.lab.test&ip=$Web1Ip")"
    try { Write-Log "direct query: Resolve-DnsName check.lab.test -Server $DnsIp -DnsOnly -> $((Resolve-DnsName check.lab.test -Server $DnsIp -DnsOnly -Type A).IPAddress -join ',')" }
    catch { Write-Log "direct query failed: $($_.Exception.Message)" }
    $resolved = $false
    try {
        $a = [System.Net.Dns]::GetHostAddresses('check.lab.test')
        Write-Log "preflight: [System.Net.Dns]::GetHostAddresses('check.lab.test') -> $($a -join ',')"
        $resolved = @($a | ForEach-Object { $_.ToString() }) -contains $Web1Ip
    }
    catch {
        $inner = $_.Exception.InnerException
        Write-Log "preflight: [System.Net.Dns]::GetHostAddresses('check.lab.test') failed: $(if ($inner) { $inner.Message } else { $_.Exception.Message })"
    }
    Write-Log "dnsd stats after the preflight: $((Get-Url "http://$DnsIp`:8053/stats") -replace "`n", '; ')"
    Show-LabCache 'after the preflight'
    if (-not $resolved -and -not $DryRun) { throw 'Preflight failed: the system resolver did not reach the lab DNS server, so the probe was not run.' }

    $probeVars = @{ LAB_DNS_IP = $DnsIp; LAB_WEB1_IP = $Web1Ip; LAB_WEB2_IP = $Web2Ip; DNSPROBE_SCENARIO_PAUSE_MS = '2000'; DOTNET_CLI_TELEMETRY_OPTOUT = '1' }
    for ($i = 1; $i -le $Passes; $i++) {
        Write-Log "##### pass $i of $Passes"
        Invoke-Probe "dnsprobe-windows-pass$i.txt" @() $probeVars
        $pi = $probeVars.Clone(); $pi['DOTNET_SYSTEM_NET_HTTP_SOCKETSHTTPHANDLER_PENDINGCONNECTIONTIMEOUTONREQUESTCOMPLETION'] = '-1'
        Invoke-Probe "dnsprobe-windows-pending-infinite-pass$i.txt" @('pending-infinite') $pi
        Invoke-Probe "dnsprobe-windows-dns-direct-pass$i.txt" @('dns-direct') $probeVars
    }
    Write-Log 'probe runs finished'
}
catch {
    Write-Log "ERROR: $($_.Exception.Message)"
    throw
}
finally {
    foreach ($p in $servers) {
        try { Stop-Process -Id $p.Id -Force -ErrorAction Stop; Write-Log "stopped pid $($p.Id)" }
        catch { Write-Log "could not stop pid $($p.Id): $($_.Exception.Message)" }
    }
    if (-not $DryRun -and -not $ruleName) {
        # Fallback if the add succeeded but its name was not captured: the .lab.test rule that was not there before.
        $ruleName = @(Get-LabRules | Where-Object { $_.Name -notin $namesBefore } | ForEach-Object { $_.Name }) | Select-Object -First 1
        if ($ruleName) { Write-Log "rule name not captured at the add; found the new .lab.test rule $ruleName" }
    }
    if ($ruleName) {
        try {
            Remove-DnsClientNrptRule -Name $ruleName -Force
            Write-Log "Remove-DnsClientNrptRule -Name $ruleName -Force"
            Remove-Item -Path $ruleFile -ErrorAction SilentlyContinue
        }
        catch { Write-Log "COULD NOT REMOVE NRPT rule $ruleName`: $($_.Exception.Message)" }
    }
    if (-not $DryRun) {
        try { Clear-DnsClientCache; Write-Log 'Clear-DnsClientCache' } catch { Write-Log "Clear-DnsClientCache failed: $($_.Exception.Message)" }
    }
    Write-Block 'Get-DnsClientNrptRule after' @(Get-DnsClientNrptRule)
    Write-Block 'Get-DnsClientNrptPolicy after' @(Get-DnsClientNrptPolicy)
    $left = @(Get-LabRules)
    Write-Log "NRPT rules for .lab.test left: $($left.Count)"
    Write-Log "log: $log"
}
