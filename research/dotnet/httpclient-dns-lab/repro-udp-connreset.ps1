# Reproduces the lab DNS server going deaf on Windows: dnsd answers a held query after the client's
# UDP socket has closed; the next query (a direct one, not through the DNS Client service) then gets no answer.
# Usage: pwsh -File udp-connreset-repro.ps1 -Dll <path to dnsd.dll> [-CloseClient:$false]
param([string]$Dll, [bool]$CloseClient = $true, [string]$Ip = '127.203.21.53')
$ErrorActionPreference = 'Stop'
$dotnet = Join-Path $env:LOCALAPPDATA 'Microsoft\dotnet\dotnet.exe'
$outFile = Join-Path $env:TEMP "dnsd-repro-$PID.out"
$env:DNSD_BIND = $Ip
$p = Start-Process $dotnet -ArgumentList "`"$Dll`"" -NoNewWindow -PassThru -RedirectStandardOutput $outFile -RedirectStandardError "$outFile.err"
Remove-Item env:DNSD_BIND
$h = [System.Net.Http.HttpClient]::new([System.Net.Http.SocketsHttpHandler]@{ UseProxy = $false })
function Get-Ctl([string]$path) { $h.GetStringAsync("http://$Ip`:8053$path").GetAwaiter().GetResult().Trim() }
try {
    for ($i = 0; $i -lt 30; $i++) { try { [void](Get-Ctl '/stats'); break } catch { Start-Sleep -Milliseconds 300 } }
    [void](Get-Ctl '/set?name=slow.lab.test&ip=127.203.21.11&hold=1')
    [void](Get-Ctl '/set?name=api.lab.test&ip=127.203.21.12')
    # A query for slow.lab.test A (ID 0x1234), sent from a socket that may close before the answer.
    $q = [byte[]](0x12, 0x34, 0x01, 0x00, 0, 1, 0, 0, 0, 0, 0, 0, 4) + [Text.Encoding]::ASCII.GetBytes('slow') + [byte[]](3) +
        [Text.Encoding]::ASCII.GetBytes('lab') + [byte[]](4) + [Text.Encoding]::ASCII.GetBytes('test') + [byte[]](0, 0, 1, 0, 1)
    $u = [System.Net.Sockets.UdpClient]::new([System.Net.IPEndPoint]::new([System.Net.IPAddress]::Loopback, 0))
    [void]$u.Send($q, $q.Length, [System.Net.IPEndPoint]::new([System.Net.IPAddress]::Parse($Ip), 53))
    Start-Sleep -Milliseconds 500
    if ($CloseClient) { $u.Close(); "client socket closed before the answer" } else { "client socket kept open" }
    "release: $(Get-Ctl '/release?name=slow.lab.test')"
    if (-not $CloseClient) { $u.Client.ReceiveTimeout = 2000; $ep = $null; "client received $($u.Receive([ref]$ep).Length) bytes"; $u.Close() }
    Start-Sleep -Milliseconds 500
    try { "next query: Resolve-DnsName api.lab.test -Server $Ip -DnsOnly -> $((Resolve-DnsName api.lab.test -Server $Ip -DnsOnly -Type A -ErrorAction Stop).IPAddress)" }
    catch { "next query: Resolve-DnsName api.lab.test -Server $Ip -DnsOnly -> FAILED: $($_.Exception.Message)" }
    "dnsd stats: $((Get-Ctl '/stats') -replace "`n", '; ')"
}
finally {
    Stop-Process -Id $p.Id -Force
    Start-Sleep -Milliseconds 300
    "dnsd stdout:"; Get-Content $outFile | ForEach-Object { "  $_" }
    Remove-Item $outFile, "$outFile.err" -ErrorAction SilentlyContinue
}
