# Builds the lab's test binaries once, then runs every benchmark group with its -cpu list.
# Quiet pass:  pwsh -File run-quiet.ps1 -Go <path to go.exe>            (-count 10, -benchtime 1s; out/quiet-*.txt)
# Smoke test:  pwsh -File run-quiet.ps1 -Go <path to go.exe> -Smoke     (-count 1, -benchtime 1x; out/smoke.txt)
# Before each group it logs the processor load (Windows has no load average) to out/quiet-run.log.
param(
  [Parameter(Mandatory)][string]$Go,
  [switch]$Smoke
)
$ErrorActionPreference = 'Stop'
$lab = $PSScriptRoot
$out = Join-Path $lab 'out'
$bin = Join-Path ([IO.Path]::GetTempPath()) 'sync-lab-windows-bin'
New-Item -ItemType Directory -Force $out, $bin | Out-Null
$env:GOTOOLCHAIN = 'local'; $env:GOFLAGS = '-mod=readonly'

# Each group: name, benchmark regex, -cpu list, binary (default = Go 1.27 defaults, nojsonv2 = GOEXPERIMENT=nojsonv2).
$groups = @(
  @{ name = 'counter';       bench = '^BenchmarkCounter$';       cpu = '1,2,4,8'; exe = 'default' }  # §4.1
  @{ name = 'mapmix';        bench = '^BenchmarkMapMix$';        cpu = '1,8';     exe = 'default' }  # §4.2
  @{ name = 'readsection';   bench = '^BenchmarkReadSection$';   cpu = '1,8';     exe = 'default' }  # §4.3
  @{ name = 'queue';         bench = '^BenchmarkQueue$';         cpu = '8';       exe = 'default' }  # §4.7
  @{ name = 'tinytasks';     bench = '^BenchmarkTinyTasks$';     cpu = '1,8';     exe = 'default' }  # §4.8
  @{ name = 'chanbuffer';    bench = '^BenchmarkChanBuffer$';    cpu = '1,8';     exe = 'default' }  # §4.9
  @{ name = 'configread';    bench = '^BenchmarkConfigRead$';    cpu = '1,2,4,8'; exe = 'default' }  # §4.12
  @{ name = 'configwrite';   bench = '^BenchmarkConfigWrite$';   cpu = '8';       exe = 'default' }  # §4.12, §6.2
  @{ name = 'deferunlock';   bench = '^BenchmarkDeferUnlock$';   cpu = '8';       exe = 'default' }  # §6.1
  @{ name = 'json';          bench = '^BenchmarkJSON(v2)?$';     cpu = '8';       exe = 'default' }  # GB-P15
  @{ name = 'json-nojsonv2'; bench = '^BenchmarkJSON$';          cpu = '8';       exe = 'nojsonv2' } # GB-P15
)

function Write-Log([string]$text) {
  $line = "$(Get-Date -AsUTC -Format 'yyyy-MM-ddTHH:mm:ssZ') $text"
  $line
  if (-not $Smoke) { $line | Add-Content (Join-Path $out 'quiet-run.log') -Encoding utf8NoBOM }
}

function Get-Load {
  $s = (Get-Counter '\Processor(_Total)\% Processor Time', '\System\Processor Queue Length' -SampleInterval 1 -MaxSamples 5).CounterSamples
  $cpu = ($s | Where-Object Path -like '*processor time' | Measure-Object CookedValue -Average).Average
  $queue = ($s | Where-Object Path -like '*queue length' | Measure-Object CookedValue -Average).Average
  'cpu {0:N1}% queue {1:N1} (5 s average)' -f $cpu, $queue
}

Push-Location $lab
try {
  Write-Log "go: $(& $Go version); $([Runtime.InteropServices.RuntimeInformation]::OSDescription)"
  Write-Log "power plan: $((powercfg /getactivescheme) -join ' ')"
  & $Go test -c -o (Join-Path $bin 'synclab.test.exe') .
  if ($LASTEXITCODE) { throw 'build failed' }
  $env:GOEXPERIMENT = 'nojsonv2'
  & $Go test -c -o (Join-Path $bin 'synclab-nojsonv2.test.exe') .
  if ($LASTEXITCODE) { throw 'build (nojsonv2) failed' }
  Remove-Item Env:GOEXPERIMENT
  $exes = @{ default = Join-Path $bin 'synclab.test.exe'; nojsonv2 = Join-Path $bin 'synclab-nojsonv2.test.exe' }

  $count = if ($Smoke) { 1 } else { 10 }
  $benchtime = if ($Smoke) { '1x' } else { '1s' }
  $smokeFile = Join-Path $out 'smoke.txt'
  if ($Smoke) { "# smoke test: -test.count 1 -test.benchtime 1x; not a timing" | Set-Content $smokeFile -Encoding utf8NoBOM }
  $start = Get-Date
  foreach ($g in $groups) {
    Write-Log "START $($g.name) cpu=$($g.cpu) exe=$($g.exe) load before: $(Get-Load)"
    $testArgs = @('-test.run', '^$', '-test.bench', $g.bench, '-test.cpu', $g.cpu,
              '-test.count', $count, '-test.benchtime', $benchtime, '-test.benchmem')
    $text = & $exes[$g.exe] @testArgs 2>&1 | ForEach-Object { "$_" }
    $code = $LASTEXITCODE
    $header = "# $($g.name): synclab.test $($testArgs -join ' ') (exe=$($g.exe)); exit=$code"
    if ($Smoke) { @($header) + $text | Add-Content $smokeFile -Encoding utf8NoBOM }
    else { @($header) + $text | Set-Content (Join-Path $out "quiet-$($g.name).txt") -Encoding utf8NoBOM }
    Write-Log "END   $($g.name) exit=$code"
  }
  Write-Log ("ALL DONE in {0:N0} s" -f ((Get-Date) - $start).TotalSeconds)
} finally { Pop-Location }
