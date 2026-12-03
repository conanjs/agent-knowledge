# Runs the non-timing probes of one group and writes one output file per run to <group>/out-native/.
# Usage: pwsh -File run-probes.ps1 -Group sync|concurrency|fundamentals|overview|followup [-Only name1,name2]
# Needs: npm install and npx tsc -p tsconfig.json in the group folder first; for sync, concurrency and overview a
# PostgreSQL 17.12 server (see README.md) with PGPORT set; NODE may point at a specific node executable.
param([Parameter(Mandatory)][string]$Group, [string[]]$Only = @())
$ErrorActionPreference = 'Continue'
$node = if ($env:NODE) { $env:NODE } else { 'node' }
$root = $PSScriptRoot
$dir = Join-Path $root $Group
$out = Join-Path $dir 'out-native'
New-Item -ItemType Directory -Force $out | Out-Null
$env:PGHOST = '127.0.0.1'
if (-not $env:PGPORT -and $Group -in 'sync','concurrency','overview') { throw 'set PGPORT to the published port of the PostgreSQL container' }

$runs = @{
  sync = [ordered]@{
    'cron-scoped'      = @{ args = @('dist/probe-cron-scoped.js') }
    'cron'             = @{ args = @('dist/probe-cron-replicas.js') }
    'cron-claimed'     = @{ args = @('dist/probe-cron-replicas.js'); env = @{ ONLY = 'claimed' } }
    'cron-skew'        = @{ args = @('dist/probe-cron-replicas.js'); env = @{ ONLY = 'skew' } }
    'cron-typo-61'     = @{ args = @('dist/probe-cron-typo.js'); env = @{ EXPR = '61 * * * * *' } }
    'cron-typo-alias'  = @{ args = @('dist/probe-cron-typo.js'); env = @{ EXPR = '0 2 * * * x' } }
    'cron-typo-parses' = @{ args = @('dist/probe-cron-typo.js'); env = @{ EXPR = '0 0 22 * * *' } }
    'db-guards'        = @{ args = @('dist/probe-db-guards.js') }
    'races'            = @{ args = @('dist/probe-races.js') }
    'tx-patterns'      = @{ args = @('dist/probe-tx-patterns.js') }
    'uow'              = @{ args = @('dist/probe-uow-request-scoped.js') }
    'cls'              = @{ args = @('dist/probe-cls-transactional.js') }
    'version-sql'      = @{ args = @('dist/probe-version-sql.js') }
  }
  concurrency = [ordered]@{
    'emitter-context'      = @{ args = @('emitter-context.cjs') }
    'socket-close-context' = @{ args = @('socket-close-context.cjs') }
    'await-kinds'          = @{ args = @('dist/probe-await-kinds.js') }
    'middleware-root'      = @{ args = @('dist/probe-middleware-root.js') }
    'artifact-new'         = @{ args = @('dist/probe-artifact-new.js') }
    'singleton-races'      = @{ args = @('dist/probe-singleton-races.js') }
    'request-context'      = @{ args = @('dist/probe-request-context.js') }
    'two-processes'        = @{ args = @('dist/probe-two-processes.js') }
    'db-guards'            = @{ args = @('dist/probe-db-guards.js') }
    'cron-replicas'        = @{ args = @('dist/probe-cron-replicas.js') }
  }
  fundamentals = [ordered]@{
    'di'                  = @{ args = @('dist/di/probe-di.js') }
    'scopes'              = @{ args = @('dist/scopes/probe-scopes.js') }
    'fix-scopes-inquirer' = @{ args = @('dist/fix/probe-fix-scopes.js', 'inquirer') }
    'fix-scopes-appget'   = @{ args = @('dist/fix/probe-fix-scopes.js', 'appget') }
    'v-scopes'            = @{ args = @('dist/verify/v-scopes.js', 'inquirer') }
    'v-appget-default'    = @{ args = @('dist/verify/v-scopes.js', 'appget-default') }
    'v-appget-noabort'    = @{ args = @('dist/verify/v-scopes.js', 'appget-noabort') }
    'lifecycle'           = @{ args = @('dist/lifecycle/probe-lifecycle.js') }
    'p503'                = @{ args = @('dist/lifecycle/probe-503.js') }
    'extra-listener'      = @{ args = @('dist/lifecycle/probe-extra-listener.js') }
    'nohooks'             = @{ args = @('dist/lifecycle/probe-nohooks.js') }
    'singleton'           = @{ args = @('dist/pipeline/probe-pipeline-order.js', 'express') }
    'scoped-guard'        = @{ args = @('dist/pipeline/probe-pipeline-order.js', 'express'); env = @{ SCOPED_APP_GUARD = '1' } }
    'scoped-filter-plain' = @{ args = @('dist/pipeline/probe-pipeline-order.js', 'express'); env = @{ SCOPED_APP_FILTER = '1'; CASES = 'plain handler,middleware (module-bound)' } }
    'singleton-plain'     = @{ args = @('dist/pipeline/probe-pipeline-order.js', 'express'); env = @{ CASES = 'plain handler,middleware (module-bound)' } }
    'validation'          = @{ args = @('dist/validation/probe-validation.js') }
    'unknown-errors'      = @{ args = @('dist/validation/probe-unknown-errors.js') }
    'v-nested'            = @{ args = @('dist/verify/v-nested.js') }
    'v-cron'              = @{ args = @('dist/verify/v-cron.js') }
  }
  overview = [ordered]@{
    'probe-smoke'    = @{ args = @('dist/probe-smoke.js') }
    'probe-v12'      = @{ args = @('dist/probe-v12.js') }
    'probe-pipeline' = @{ args = @('dist/probe-pipeline.js') }
    'probe-reply'    = @{ args = @('dist/probe-reply.js') }
    'probe-tdz'      = @{ args = @('dist/probe-tdz.js') }
    'probe-db'       = @{ args = @('dist/probe-db.js') }
  }
  followup = [ordered]@{
    'cron-shutdown-order' = @{ args = @('dist/probe-cron-shutdown-order.js') }
    'shutdown-signals'    = @{ args = @('dist/probe-shutdown-signals.js', 'parent') }
    'shutdown-listeners'  = @{ args = @('dist/probe-shutdown-listeners.js', '12') }
  }
}

Push-Location $dir
try {
  foreach ($name in $runs[$Group].Keys) {
    if ($Only.Count -and $name -notin $Only) { continue }
    $r = $runs[$Group][$name]
    $saved = @{}
    if ($r.env) { foreach ($k in $r.env.Keys) { $saved[$k] = [Environment]::GetEnvironmentVariable($k); [Environment]::SetEnvironmentVariable($k, $r.env[$k]) } }
    $file = Join-Path $out "$name.txt"
    $envText = if ($r.env) { ($r.env.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" }) -join ' ' } else { '' }
    "# $([Runtime.InteropServices.RuntimeInformation]::OSDescription) $([Runtime.InteropServices.RuntimeInformation]::OSArchitecture), node $(& $node -v); $(Get-Date -AsUTC -Format 'yyyy-MM-ddTHH:mm:ssZ'); $envText node $($r.args -join ' ')" | Set-Content $file -Encoding utf8NoBOM
    & $node @($r.args) *>> $file
    "exit=$LASTEXITCODE" | Add-Content $file -Encoding utf8NoBOM
    if ($r.env) { foreach ($k in $r.env.Keys) { [Environment]::SetEnvironmentVariable($k, $saved[$k]) } }
    "$name exit=$LASTEXITCODE"
  }
} finally { Pop-Location }
