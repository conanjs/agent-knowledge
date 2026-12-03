<#
run-matrix.ps1: the Windows x64 Node.js matrix for agent-knowledge tracker items T-53 (Node part) and T-55.
Runs the lab scripts of the six V8 / Node.js docs (runs.json, built by tools/gen-runs.mjs from the docs) on the official
Node.js 22.23.4, 24.22.1 and 25.7.0 zips, calling node.exe directly, and, with -Wsl, the T-55 timing scripts on the
Linux x64 builds in WSL Ubuntu-24.04. Before every run it logs the machine state (CPU load from
\Processor(_Total)\% Processor Time, AC power, power plan, busy processes) into the output file and out\runs.csv.

Output: out\<doc>\<id>__<build>[__<variant>]__r<k>.txt   (variant: b14 = the doc's 14.1-mask copy, aswritten = the
script exactly as the doc prints it, without the Windows path changes of tools/make-win.mjs)

Examples
  .\run-matrix.ps1 -Phase behavior                 # phase 1: everything that prints no time
  .\run-matrix.ps1 -Phase behavior -AsWritten      # also the unmodified scripts, to record how they fail on Windows
  .\run-matrix.ps1 -Phase timing -Wsl              # phase 2: timing and load-sensitive scripts, Windows and WSL
  .\run-matrix.ps1 -Phase timing -DryRun           # list what would run, with an estimate
  .\run-matrix.ps1 -Electron                       # the pointer-compression check in a signed Electron app
  .\run-matrix.ps1 -Phase behavior -Versions electron -ElectronExe <electron.exe> -OutRoot out\electron-45.6.0
                                                   # T-53, 2026-12-03: every non-timing entry in an Electron run as
                                                   # Node (ELECTRON_RUN_AS_NODE=1), with the 14.1-mask copies as on 25.7.0
#>
param(
  [ValidateSet('behavior', 'timing', 'all')] [string]$Phase = 'all',
  [string[]]$Versions = @('22.23.4', '24.22.1', '25.7.0'),
  [string[]]$Docs,
  [string]$Only,                       # regex on the entry id
  [switch]$AsWritten,
  [switch]$Norm,                       # scripts that parse a child's output: run with tools\win-shim.mjs preloaded
  [switch]$OnlyChild,                  # only the entries whose script uses node:child_process
  [switch]$Wsl,                        # T-55: timing entries marked wsl, on the Linux x64 builds
  [string[]]$WslBuilds = @('lx-24.22.1', 'lx-24.22.3', 'lx-24.22.3-pc'),
  [switch]$NoWindows,                  # with -Wsl: only the WSL runs
  [switch]$Electron,
  [string]$ElectronExe,
  [int]$Repeat = 0,                    # override the doc's repeat count
  [double]$MaxCpu = 0,                 # wait (up to 10 min) until the CPU load is below this before each run; 0 = no wait
  [switch]$DryRun,
  [switch]$Resume,                     # skip a run whose output file already exists
  [int]$TimeoutSec = 600,              # per process; an entry's "timeout" in runs.json overrides it
  [string]$OutRoot
)
$script:RunTimeoutSec = $TimeoutSec
$ErrorActionPreference = 'Stop'
$Lab = $PSScriptRoot
if (-not $OutRoot) { $OutRoot = Join-Path $Lab 'out' }
$NodeRoot = Join-Path $env:LOCALAPPDATA 'Programs\node-lab'
$Tmp = Join-Path $Lab 'tmp'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$OutputEncoding = [Text.UTF8Encoding]::new($false)
$Utf8 = [Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Windows.Forms
$runs = Get-Content (Join-Path $Lab 'runs.json') -Raw | ConvertFrom-Json
$WslDistro = 'Ubuntu-24.04'

function Hide-UserPath([string]$s) { $s.Replace($env:LOCALAPPDATA, '%LOCALAPPDATA%').Replace($env:USERPROFILE, '%USERPROFILE%') }

function Get-MachineState {
  # the 1-second sample Wait-Quiet just took, when there is one; else a fresh 1-second sample
  $cpu = if ($script:QuietCpu -ne $null) { $script:QuietCpu } else { (Get-Counter '\Processor(_Total)\% Processor Time' -SampleInterval 1 -MaxSamples 1).CounterSamples[0].CookedValue }
  $script:QuietCpu = $null
  $p = [System.Windows.Forms.SystemInformation]::PowerStatus
  $plan = ((powercfg /getactivescheme) -replace '.*\((.*)\).*', '$1').Trim()
  $busyNames = 'node', 'dotnet', 'msbuild', 'cl', 'link', 'cargo', 'rustc', 'java', 'python', 'python3.15', 'clang', 'gcc', 'cmake', 'ninja', 'chrome', 'docker', 'com.docker.backend', 'vmmem', 'vmmemWSL', 'bun', 'deno', 'electron', 'GitHubDesktop'
  $busy = Get-Process -ErrorAction SilentlyContinue | Where-Object { $busyNames -contains $_.ProcessName } | Group-Object ProcessName | ForEach-Object { "$($_.Name)x$($_.Count)" }
  [pscustomobject]@{ Time = (Get-Date).ToString('yyyy-MM-ddTHH:mm:ss'); Cpu = [math]::Round($cpu, 1); Ac = "$($p.PowerLineStatus)"; Battery = [int]($p.BatteryLifePercent * 100); Plan = $plan; Busy = ($busy -join ' ') }
}

function Wait-Quiet {
  # Before each run: one 1-second CPU sample must be below -MaxCpu; retried for up to 3 minutes, then the run starts
  # anyway. The waits are counted in $script:QuietWait (seconds) and written into the run's header.
  $script:QuietWait = 0; $script:QuietCpu = $null
  if ($MaxCpu -le 0) { return }
  $t0 = Get-Date; $deadline = $t0.AddMinutes(3)
  while ($true) {
    $c = (Get-Counter '\Processor(_Total)\% Processor Time' -SampleInterval 1 -MaxSamples 1).CounterSamples[0].CookedValue
    $script:QuietCpu = $c
    if ($c -lt $MaxCpu -or (Get-Date) -ge $deadline) { break }
    Write-Host ("  waiting: CPU {0:N0}% >= {1}%" -f $c, $MaxCpu)
  }
  $script:QuietWait = [int]((Get-Date) - $t0).TotalSeconds
}

function ConvertTo-ArgString([string[]]$a) {
  ($a | ForEach-Object { if ($_ -match '[\s"]' -or $_ -eq '') { '"' + ($_ -replace '(\\*)"', '$1$1\"') + '"' } else { $_ } }) -join ' '
}

# Runs one process, waits for it, returns its stdout and stderr lines (UTF-8), exit code and wall time.
function Invoke-Captured([string]$Exe, [string[]]$ArgList, [string]$Cwd, [hashtable]$EnvVars) {
  $o = [IO.Path]::GetTempFileName(); $e = [IO.Path]::GetTempFileName()
  $saved = @{}
  if ($EnvVars) { foreach ($k in $EnvVars.Keys) { $saved[$k] = [Environment]::GetEnvironmentVariable($k); [Environment]::SetEnvironmentVariable($k, $EnvVars[$k]) } }
  try {
    $sw = [Diagnostics.Stopwatch]::StartNew()
    $p = Start-Process -FilePath $Exe -ArgumentList (ConvertTo-ArgString $ArgList) -WorkingDirectory $Cwd -NoNewWindow -PassThru -RedirectStandardOutput $o -RedirectStandardError $e
    $timedOut = -not $p.WaitForExit($script:RunTimeoutSec * 1000)
    if ($timedOut) { $p.Kill($true); $p.WaitForExit() }   # this run's own process tree only
    $sw.Stop()
    $err = [string[]][IO.File]::ReadAllLines($e, $Utf8)
    if ($timedOut) { $err = @($err) + "[stopped by run-matrix.ps1 after $($script:RunTimeoutSec) s]" }
    [pscustomobject]@{ Out = [string[]][IO.File]::ReadAllLines($o, $Utf8); Err = $err; Exit = $(if ($timedOut) { 'timeout' } else { $p.ExitCode }); Ms = [int]$sw.Elapsed.TotalMilliseconds }
  } finally {
    # restore; a variable that was not set is removed (PowerShell passes $null as "", which left it set but empty)
    foreach ($k in $saved.Keys) { if ($null -eq $saved[$k]) { Remove-Item "Env:$k" -ErrorAction SilentlyContinue } else { [Environment]::SetEnvironmentVariable($k, $saved[$k]) } }
    Remove-Item $o, $e -ErrorAction SilentlyContinue
  }
}

# A node run inside a special handler: stdout lines only (stderr goes to the handler's stderr list).
$script:SpecialErr = [Collections.Generic.List[string]]::new()
function Invoke-NodeLines([string]$Node, [string[]]$ArgList, [string]$Cwd) {
  $r = Invoke-Captured $Node $ArgList $Cwd $(if ($ElectronExe -and $Node -eq $ElectronExe) { @{ ELECTRON_RUN_AS_NODE = '1' } } else { $null })
  foreach ($l in $r.Err) { $script:SpecialErr.Add($l) }
  if ($r.Exit -ne 0) { $script:SpecialErr.Add("[exit $($r.Exit)] node $($ArgList -join ' ')") }
  $r.Out
}

# --- the engine catalog's shell pipelines (mega.sh, overflow.sh, big.sh, evalcost.sh, constlet.sh), line by line
function Select-Unique([string[]]$l) { $l | Sort-Object -Unique -CaseSensitive }
$Special = @{
  'mega-ic'           = {
    param($Node, $Dir)
    # node --log-ic --logfile=/tmp/ic.log --no-logfile-per-isolate /work/mega.mjs > /dev/null
    $null = Invoke-NodeLines $Node @('--log-ic', "--logfile=$Tmp\ic.log", '--no-logfile-per-isolate', "$Dir\mega.mjs") $Tmp
    'IC state changes at the o.id reads of id4 (line 4) and id8 (line 5):'
    # grep '^LoadIC' /tmp/ic.log | awk -F, '$4==4 || $4==5 {print "line " $4 ": " $6 " -> " $7}' | sort -u
    Select-Unique (Get-Content "$Tmp\ic.log" | Where-Object { $_ -cmatch '^LoadIC' } | ForEach-Object { $f = $_ -split ','; if ($f[3] -eq '4' -or $f[3] -eq '5') { "line $($f[3]): $($f[5]) -> $($f[6])" } })
    # node --v8-options | grep -A1 -- '--max-valid-polymorphic-map-count'
    $o = Invoke-NodeLines $Node @('--v8-options') $Dir; $keep = @{}
    for ($i = 0; $i -lt $o.Count; $i++) { if ($o[$i].Contains('--max-valid-polymorphic-map-count')) { $keep[$i] = 1; $keep[$i + 1] = 1 } }
    $keep.Keys | Sort-Object | Where-Object { $_ -lt $o.Count } | ForEach-Object { $o[$_] }
    # node --log-ic --logfile=/tmp/ic5.log --no-logfile-per-isolate /work/five.mjs
    Invoke-NodeLines $Node @('--log-ic', "--logfile=$Tmp\ic5.log", '--no-logfile-per-isolate', "$Dir\five.mjs") $Tmp
    'five.mjs, o.id read (line 2):'
    Select-Unique (Get-Content "$Tmp\ic5.log" | Where-Object { $_ -cmatch '^LoadIC' } | ForEach-Object { $f = $_ -split ','; if ($f[3] -eq '2') { "$($f[5]) -> $($f[6])" } })
  }
  'overflow-deopt'    = {
    param($Node, $Dir)
    # node --allow-natives-syntax --trace-deopt overflow.mjs | grep -oE '<re>' | sed -E 's/\): begin.*JSFunction/) in/'
    $re = [regex]'reason: [^)]*\).*JSFunction [A-Za-z0-9]+|^hashGrow.*'
    Invoke-NodeLines $Node @('--allow-natives-syntax', '--trace-deopt', 'overflow.mjs') $Dir | ForEach-Object { foreach ($m in $re.Matches($_)) { $m.Value -creplace '\): begin.*JSFunction', ') in' } }
  }
  'big'               = {
    param($Node, $Dir)
    Invoke-NodeLines $Node @('--allow-natives-syntax', 'big.mjs') $Dir
    # ... --print-bytecode big.mjs | grep -o 'Bytecode length: [0-9]*' | awk '$3 > 10000' | sort -u -t: -k2 -n
    $lens = Invoke-NodeLines $Node @('--allow-natives-syntax', '--print-bytecode', 'big.mjs') $Dir | ForEach-Object { foreach ($m in [regex]::Matches($_, 'Bytecode length: [0-9]*')) { $m.Value } } | Where-Object { [double](($_ -split '\s+')[2]) -gt 10000 }
    $lens | Group-Object { [int](($_ -split ':')[1]) } | Sort-Object { [int]$_.Name } | ForEach-Object { $_.Group[0] }
    # ... --trace-opt big.mjs | grep -o 'disabled optimization.*' | sed -E 's/0x[0-9a-f]+ //' | sort | uniq -c
    $re1 = [regex]'0x[0-9a-f]+ '
    $d = Invoke-NodeLines $Node @('--allow-natives-syntax', '--trace-opt', 'big.mjs') $Dir | ForEach-Object { foreach ($m in [regex]::Matches($_, 'disabled optimization.*')) { $re1.Replace($m.Value, '', 1) } }
    $d | Sort-Object -CaseSensitive | Group-Object -CaseSensitive | ForEach-Object { '{0,7} {1}' -f $_.Count, $_.Name }
  }
  'evalcost-bytecode' = {
    param($Node, $Dir)
    foreach ($f in 'plain', 'withEval') {
      $bc = Invoke-NodeLines $Node @('--allow-natives-syntax', '--print-bytecode', "--print-bytecode-filter=$f", 'evalcost.mjs') $Dir
      $alloc = @($bc | ForEach-Object { foreach ($m in [regex]::Matches($_, ' Create[A-Za-z]*(Context|Arguments)')) { $m.Value.Replace(' ', '') } })
      $slots = @($bc | Where-Object { $_ -cmatch ' (Lda|Sta)CurrentContextSlot' }).Count
      "$f bytecode: allocations [$(($alloc | ForEach-Object { "$_ " }) -join '')], context-slot loads and stores: $slots"
    }
  }
  'constlet'          = {
    param($Node, $Dir)
    $res = @{}
    foreach ($f in 'withLet', 'withConst') {
      $re1 = [regex]'\(0x[0-9a-f]+ @ [0-9]+\)'
      $res[$f] = @(Invoke-NodeLines $Node @('--print-bytecode', "--print-bytecode-filter=$f", 'constlet.js') $Dir | Where-Object { $_ -cmatch '@ +[0-9]+ :' } | ForEach-Object { $re1.Replace(([regex]'.*@ +[0-9]+ : [0-9a-f ]+').Replace($_, '', 1), '', 1) })
      "${f}: $($res[$f].Count) bytecodes"
    }
    if (($res['withLet'] -join "`n") -ceq ($res['withConst'] -join "`n")) { 'bytecode identical' } else { 'bytecode differs' }
    # Windows prints code addresses without 0x (for example "(0000010C983835C2 @ 28)"), which the doc's second sed
    # expression does not match; the same comparison with the 0x made optional:
    $w = @{}; foreach ($f in 'withLet', 'withConst') { $w[$f] = ($res[$f] | ForEach-Object { $_ -creplace '\((0x)?[0-9a-fA-F]+ @ [0-9]+\)', '' }) -join "`n" }
    "# with the address pattern also matching addresses without 0x: $(if ($w['withLet'] -ceq $w['withConst']) { 'bytecode identical' } else { 'bytecode differs' })"
  }
}
# evalcost.sh line 1's awk, applied to the output of the evalcost-timing entry
$PostFilter = @{
  'evalcost-awk' = { param([string[]]$l) $n = 0; foreach ($x in $l) { if ($x -cmatch 'Scavenge') { $n++ }; if ($x -cmatch 'calls') { "$x, scavenges so far: $n" } } }
}

function Get-NodeExe([string]$v) { Join-Path $NodeRoot "$v\node.exe" }

$wslHome = $null
function Get-WslHome { if (-not $script:wslHome) { $script:wslHome = (wsl -d $WslDistro --exec printenv HOME).Trim() }; $script:wslHome }
function Get-WslNode([string]$b) {
  $h = Get-WslHome
  switch ($b) {
    'lx-24.22.1' { "$h/node-lab/node-v24.22.1-linux-x64/bin/node" }
    'lx-24.22.3' { "$h/node-lab/node-v24.22.3-linux-x64/bin/node" }
    'lx-24.22.3-pc' { "$h/node-pc/node-v24.22.3-linux-x64-pointer-compression/bin/node" }
    default { throw "unknown WSL build $b" }
  }
}

$csv = Join-Path $OutRoot 'runs.csv'
New-Item -ItemType Directory -Force $OutRoot, $Tmp | Out-Null
if (-not (Test-Path $csv)) { 'time,phase,doc,id,build,variant,rep,exit,wall_ms,cpu_pct,ac,plan,busy' | Set-Content -Encoding utf8 $csv }

function Write-Run($e, [string]$build, [string]$variant, [int]$rep, [string]$cmdText, $state, $res, [string[]]$lines, [string[]]$raw) {
  $dir = Join-Path $OutRoot $e.doc; New-Item -ItemType Directory -Force $dir | Out-Null
  $name = "$($e.id)__$build" + $(if ($variant) { "__$variant" } else { '' }) + "__r$rep"
  $hdr = @(
    "# doc: $($e.doc) | entry: $($e.id) | build: $build$(if ($variant) { " ($variant)" }) | run $rep",
    "# command: $(Hide-UserPath $cmdText)",
    "# machine before the run: $($state.Time) | CPU $($state.Cpu)% | power line $($state.Ac), battery $($state.Battery)% | plan $($state.Plan) | busy: $($state.Busy)$(if ($MaxCpu -gt 0) { " | start criterion: a 1-second CPU sample below $MaxCpu% (waited $($script:QuietWait) s)" })",
    "# exit $($res.Exit) | wall $($res.Ms) ms",
    '# ---- output'
  )
  $body = @($hdr) + @($lines)
  if ($res.Err.Count) { $body += '# ---- stderr'; $body += $res.Err }
  [IO.File]::WriteAllLines((Join-Path $dir "$name.txt"), [string[]]$body, $Utf8)
  if ($raw) { [IO.File]::WriteAllLines((Join-Path $dir "$name.raw.txt"), [string[]]$raw, $Utf8) }
  ('{0},{1},{2},{3},{4},{5},{6},{7},{8},{9},{10},{11},"{12}"' -f $state.Time, $Phase, $e.doc, $e.id, $build, $variant, $rep, $res.Exit, $res.Ms, $state.Cpu, $state.Ac, $state.Plan, $state.Busy) | Add-Content -Encoding utf8 $csv
}

function Invoke-Entry($e, [string]$build, [string]$variant, [int]$rep) {
  $isWsl = $build -like 'lx-*'
  $folder = switch ($variant) { { $_ -in 'b14', 'b14norm' } { "scripts-b14\$($e.doc)" } 'aswritten' { "scripts\$($e.doc)" } default { "scripts-win\$($e.doc)" } }
  $dir = Join-Path $Lab $folder
  $script = $e.script
  if ($variant -in 'b14', 'b14norm') { $ext = [IO.Path]::GetExtension($script); $script = $script.Substring(0, $script.Length - $ext.Length) + '.b14' + $ext }
  $shim = if ($variant -in 'norm', 'b14norm') { @('--import=file:///' + ((Join-Path $Lab 'tools\win-shim.mjs') -replace '\\', '/')) } else { @() }
  $nodeArgs = @($shim) + @($e.flags) + $(if ($script) { @($script) } else { @() }) + @($e.args)
  $envVars = @{}; if ($e.env) { foreach ($p in $e.env.PSObject.Properties) { $envVars[$p.Name] = [string]$p.Value } }
  if ($isWsl) {
    $node = Get-WslNode $build
    $cmdText = "wsl -d $WslDistro --cd ~/labs-js/scripts/$($e.doc) --exec $node $($nodeArgs -join ' ')".Replace((Get-WslHome), '~')
  } elseif ($build -eq 'electron') {
    $node = $ElectronExe; $envVars['ELECTRON_RUN_AS_NODE'] = '1'
    $cmdText = "ELECTRON_RUN_AS_NODE=1 $node $($nodeArgs -join ' ')"
  } else {
    $node = Get-NodeExe $build
    $cmdText = $(if ($envVars.Count) { ($envVars.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value) " }) -join '' } else { '' }) + "$node $(if ($e.special -and -not $e.script) { "<handler $($e.special)>" } else { ConvertTo-ArgString $nodeArgs })"
  }
  $outFile = Join-Path $OutRoot "$($e.doc)\$($e.id)__$build$(if ($variant) { "__$variant" })__r$rep.txt"
  if ($Resume -and (Test-Path $outFile)) { return }
  if ($DryRun) { Write-Host "DRY $($e.doc)/$($e.id) $build $variant r$rep :: $(Hide-UserPath $cmdText)"; return }
  $script:RunTimeoutSec = if ($e.timeout) { [int]$e.timeout } else { $TimeoutSec }
  Wait-Quiet
  Get-ChildItem $Tmp -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
  $state = Get-MachineState
  $raw = $null
  if ($isWsl) {
    $res = Invoke-Captured 'wsl.exe' (@('-d', $WslDistro, '--cd', "$(Get-WslHome)/labs-js/scripts/$($e.doc)", '--exec', $node) + $nodeArgs) $Lab $null
    $lines = $res.Out
  } elseif ($e.special -and -not $e.script) {
    $script:SpecialErr.Clear()
    $sw = [Diagnostics.Stopwatch]::StartNew()
    $lines = [string[]](& $Special[$e.special] $node $dir)
    $sw.Stop()
    $res = [pscustomobject]@{ Out = $lines; Err = [string[]]$script:SpecialErr.ToArray(); Exit = 0; Ms = [int]$sw.Elapsed.TotalMilliseconds }
  } else {
    $res = Invoke-Captured $node $nodeArgs $dir $envVars
    $lines = $res.Out
  }
  if ($e.merge) { $lines = @($lines) + @($res.Err); $res.Err = [string[]]@() }
  if ($e.grep -or $e.sed -or ($e.special -and $e.script)) {
    $raw = $lines
    if ($e.grep) { $lines = @($lines | Where-Object { $_ -cmatch $e.grep }) }
    if ($e.sed) { $lines = @($lines | ForEach-Object { $_ -creplace $e.sed[0], $e.sed[1] }) }
    if ($e.special -and $e.script) { $lines = @(& $PostFilter[$e.special] $lines) }
  }
  Write-Run $e $build $variant $rep $cmdText $state $res $lines $raw
  Write-Host ("{0}/{1} {2} {3} r{4}: exit {5}, {6} ms, CPU before {7}%" -f $e.doc, $e.id, $build, $variant, $rep, $res.Exit, $res.Ms, $state.Cpu)
}

# ---------------------------------------------------------------- what to run
if ($Electron) {
  if (-not $ElectronExe) { $ElectronExe = Get-ChildItem (Join-Path $env:LOCALAPPDATA 'GitHubDesktop') -Filter GitHubDesktop.exe -Recurse | Where-Object { $_.DirectoryName -match 'app-' } | Sort-Object { [version]($_.Directory.Name -replace 'app-', '') } | Select-Object -Last 1 -ExpandProperty FullName }
  $sig = Get-AuthenticodeSignature $ElectronExe
  Write-Host "Electron app: $(Hide-UserPath $ElectronExe) | signature $($sig.Status) | $($sig.SignerCertificate.Subject)"
  $pc = @(
    [pscustomobject]@{ doc = 'electron'; id = 'buildfacts'; script = $null; flags = @('-p', 'const c=process.config.variables; JSON.stringify({electron:process.versions.electron,node:process.version,v8:process.versions.v8,arch:process.arch,pc:c.v8_enable_pointer_compression,smi31:c.v8_enable_31bit_smis_on_64bit_arch,sandbox:c.v8_enable_sandbox})'); args = @() },
    [pscustomobject]@{ doc = 'electron'; id = 'values'; script = 'values.mjs'; flags = @('--allow-natives-syntax'); args = @(); srcdoc = 'object' },
    [pscustomobject]@{ doc = 'electron'; id = 'smi-compiler'; script = 'smi.mjs'; flags = @('--allow-natives-syntax'); args = @(); srcdoc = 'compiler' },
    [pscustomobject]@{ doc = 'electron'; id = 'smi-object'; script = 'smi.js'; flags = @('--allow-natives-syntax'); args = @(); srcdoc = 'object' },
    # added 2026-12-03 (T-53, npm Electron 45.6.0): the other probes E7 ran in the object and compiler docs
    [pscustomobject]@{ doc = 'electron'; id = 'heap8192'; script = $null; flags = @('--max-old-space-size=8192', '-p', 'const c=process.config.variables; JSON.stringify({objprint:c.v8_enable_object_print,limitMiB:require("v8").getHeapStatistics().heap_size_limit/2**20})'); args = @() },
    [pscustomobject]@{ doc = 'electron'; id = 'heap16384'; script = $null; flags = @('--max-old-space-size=16384', '-p', 'require("v8").getHeapStatistics().heap_size_limit/2**20'); args = @() },
    [pscustomobject]@{ doc = 'electron'; id = 'litprobe'; script = 'litprobe.mjs'; flags = @('--allow-natives-syntax'); args = @(); srcdoc = 'object' },
    [pscustomobject]@{ doc = 'electron'; id = 'abprobe'; script = 'abprobe.js'; flags = @('--expose-gc'); args = @(); srcdoc = 'object' },
    [pscustomobject]@{ doc = 'electron'; id = 'smi30'; script = 'smi30.js'; flags = @('--allow-natives-syntax', '--trace-deopt'); args = @(); srcdoc = 'compiler' }
  )
  foreach ($e in $pc) {
    $dir = Join-Path $Lab "scripts-win\$(if ($e.srcdoc) { $e.srcdoc } else { 'object' })"
    $state = Get-MachineState
    $nodeArgs = @($e.flags) + $(if ($e.script) { @($e.script) } else { @() })
    $res = Invoke-Captured $ElectronExe $nodeArgs $dir @{ ELECTRON_RUN_AS_NODE = '1' }
    Write-Run $e 'electron' '' 1 "ELECTRON_RUN_AS_NODE=1 $ElectronExe $(ConvertTo-ArgString $nodeArgs)  (signature: $($sig.Status), $($sig.SignerCertificate.Subject -replace ',.*', ''))" $state $res $res.Out $null
    Write-Host "electron/$($e.id): exit $($res.Exit)"
  }
  return
}

$sel = $runs | Where-Object {
  ($Phase -eq 'all' -or ($Phase -eq 'behavior' -and $_.kind -eq 'behavior') -or ($Phase -eq 'timing' -and $_.kind -in 'timing', 'quiet')) -and
  (-not $Docs -or $Docs -contains $_.doc) -and (-not $Only -or $_.id -match $Only)
}
$jobs = [Collections.Generic.List[object]]::new()
$maxRep = ($sel | ForEach-Object { if ($Repeat) { $Repeat } else { [int]$_.repeat } } | Measure-Object -Maximum).Maximum
# Round by round: run 1 of everything, then run 2, then run 3 (as the docs' third run did).
for ($r = 1; $r -le $maxRep; $r++) {
  foreach ($e in $sel) {
    $rep = if ($Repeat) { $Repeat } else { [int]$e.repeat }
    if ($r -gt $rep) { continue }
    $child = $e.script -and (Get-Content (Join-Path $Lab "scripts-win\$($e.doc)\$($e.script)") -Raw) -match 'child_process'
    if ($OnlyChild -and -not $child) { continue }
    $plain = if ($Norm -and $child) { 'norm' } else { '' }
    $b14v = if ($Norm -and $child) { 'b14norm' } else { 'b14' }
    if (-not $NoWindows) {
      foreach ($v in $Versions) {
        if (-not ($e.b14 -eq 'only' -and $v -eq '25.7.0')) { $jobs.Add(@($e, $v, $plain, $r)) }
        if ($e.b14 -and $v -in '25.7.0', 'electron') { $jobs.Add(@($e, $v, $b14v, $r)) }
        if ($AsWritten -and $r -eq 1 -and $e.script) {
          $a = Join-Path $Lab "scripts\$($e.doc)\$($e.script)"; $w = Join-Path $Lab "scripts-win\$($e.doc)\$($e.script)"
          if ((Test-Path $a) -and ((Get-Content $a -Raw) -cne (Get-Content $w -Raw))) { $jobs.Add(@($e, $v, 'aswritten', $r)) }
        }
      }
    }
    if ($Wsl -and $e.wsl) { foreach ($b in $WslBuilds) { $jobs.Add(@($e, $b, '', $r)) } }
  }
}
if ($Wsl -and -not $DryRun) {
  # the scripts as the docs print them (Linux paths work there), copied to the WSL home for native file I/O
  $wslLab = "$(Get-WslHome)/labs-js"
  wsl -d $WslDistro --exec bash -c "rm -rf '$wslLab' && mkdir -p '$wslLab' && cp -r /mnt/d/Company/labs-windows/js/scripts '$wslLab/'" | Out-Null
}
Write-Host "runs to do: $($jobs.Count) (phase $Phase)"
foreach ($j in $jobs) { Invoke-Entry $j[0] $j[1] $j[2] $j[3] }
