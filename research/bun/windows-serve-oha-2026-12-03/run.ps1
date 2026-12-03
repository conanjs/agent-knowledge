# T-31 quiet-wave run: Bun.serve static route (/s) against a handler route (/h), both answering "OK".
# Server: oven/bun:1.4.5 pinned to one CPU. Client: oha 1.17.0 in its own container on six other CPUs, sharing the
# server's network namespace (127.0.0.1). Each measured run: 10 s, 64 connections, after the Windows CPU use (2 s
# average) is below -MaxCpu. Routes alternate; one 3 s warm-up per route is discarded. Run alone on a quiet machine:
#   pwsh -NoProfile -File D:\Company\labs-windows\round-1203\w2-t31\run.ps1
param([int]$Runs = 7, [int]$Seconds = 10, [int]$Conns = 64, [double]$MaxCpu = 20, [int]$WaitSeconds = 120)
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$out = Join-Path $here 'out'
New-Item -ItemType Directory -Force $out | Out-Null
$log = Join-Path $out 'runlog.txt'
$bun = 'oven/bun@sha256:3aa040e5445efa09d75bb428a64ba50db13e2b3ac9b6b0c7f145615f62b2ee18'
$oha = 'ghcr.io/hatoo/oha@sha256:9e8cd7468794d692acda410de42738aa1d2fa0268a5c56d1d58581874ee2b0eb'
$srv = 'r1203-w2-t31-srv'
$srvCpus = '2'; $cliCpus = '6-11'

function Write-Log($m) { $m | Tee-Object -FilePath $log -Append }
function Get-Cpu {
    (Get-Counter '\Processor(_Total)\% Processor Time' -SampleInterval 1 -MaxSamples 2).CounterSamples.CookedValue |
        Measure-Object -Average | ForEach-Object Average
}
function Wait-Quiet {
    $deadline = (Get-Date).AddSeconds($WaitSeconds)
    do { $c = Get-Cpu; if ($c -lt $MaxCpu) { return ('{0:N1}%' -f $c) } } while ((Get-Date) -lt $deadline)
    return ('{0:N1}% BUSY' -f $c)
}
function Invoke-Oha([string]$path, [int]$secs, [string]$file, [string]$name = '') {
    $n = $name ? @('--name', $name) : @()
    docker run --rm @n --cpuset-cpus=$cliCpus --network "container:$srv" $oha `
        -z "${secs}s" -c $Conns --no-tui --output-format json "http://127.0.0.1:3000$path" > $file
    if ($LASTEXITCODE -ne 0) { throw "oha exit $LASTEXITCODE for $path" }
}

Write-Log ("== t31 quiet pass {0:yyyy-MM-dd HH:mm:ss} | server cpus {1} | client cpus {2} | {3} runs x {4} s, {5} connections" -f (Get-Date), $srvCpus, $cliCpus, $Runs, $Seconds, $Conns)
docker rm -f $srv 2>$null | Out-Null
try {
    docker run -d --name $srv --cpuset-cpus=$srvCpus -v "${here}:/w:ro" -w /w $bun bun server.ts | Out-Null
    $deadline = (Get-Date).AddSeconds(30)
    do { Start-Sleep -Milliseconds 500; $ready = docker logs $srv 2>&1 | Select-String 'ready' } until ($ready -or (Get-Date) -gt $deadline)
    if (-not $ready) { throw 'server did not start' }
    Write-Log "server: $ready"
    # Response headers of both routes, from a second container in the same network namespace.
    docker run --rm --network "container:$srv" $bun bun -e @'
for (const p of ["/s", "/h"]) {
  const r = await fetch("http://127.0.0.1:3000" + p);
  console.log(p, r.status, JSON.stringify([...r.headers]), JSON.stringify(await r.text()));
}
'@ 2>&1 | ForEach-Object { Write-Log "headers $_" }

    foreach ($p in '/s', '/h') { Invoke-Oha $p 3 (Join-Path $out ("warmup" + $p.Replace('/', '_') + '.json')) }

    for ($i = 1; $i -le $Runs; $i++) {
        $order = ($i % 2) ? @('/s', '/h') : @('/h', '/s')
        foreach ($p in $order) {
            $cpu = Wait-Quiet
            $f = Join-Path $out ("run{0}{1}.json" -f $i, $p.Replace('/', '_'))
            Invoke-Oha $p $Seconds $f
            $j = Get-Content $f -Raw | ConvertFrom-Json
            Write-Log ("run{0} {1} start CPU {2} | {3:N0} req/s | status {4} | errors {5}" -f $i, $p, $cpu,
                $j.summary.requestsPerSec, ($j.statusCodeDistribution | ConvertTo-Json -Compress), ($j.errorDistribution | ConvertTo-Json -Compress))
        }
    }

    # Diagnostic run, not measured: is the server CPU the limit? Sample docker stats 5 s into a 10 s static-route run.
    $diag = Start-Job -ScriptBlock { param($srv, $oha, $cli, $c)
        docker run --rm --name r1203-w2-t31-cli --cpuset-cpus=$cli --network "container:$srv" $oha -z 10s -c $c --no-tui --output-format json http://127.0.0.1:3000/s | Out-Null
    } -ArgumentList $srv, $oha, $cliCpus, $Conns
    Start-Sleep -Seconds 5
    docker stats --no-stream --format '{{.Name}} CPU {{.CPUPerc}}' $srv r1203-w2-t31-cli 2>&1 | ForEach-Object { Write-Log "diag $_" }
    Wait-Job $diag | Out-Null; Remove-Job $diag

    # Medians.
    $med = @{}
    foreach ($p in '/s', '/h') {
        $v = 1..$Runs | ForEach-Object { (Get-Content (Join-Path $out ("run{0}{1}.json" -f $_, $p.Replace('/', '_'))) -Raw | ConvertFrom-Json).summary.requestsPerSec } | Sort-Object
        $med[$p] = $v[[int][Math]::Floor($v.Count / 2)]
        Write-Log ("{0} sorted req/s: {1} | median {2:N0}" -f $p, (($v | ForEach-Object { '{0:N0}' -f $_ }) -join ', '), $med[$p])
    }
    Write-Log ("static/handler median ratio: {0:N3}" -f ($med['/s'] / $med['/h']))
}
finally {
    docker rm -f $srv 2>$null | Out-Null
    Write-Log ("== done {0:HH:mm:ss}" -f (Get-Date))
}
