# T-24 lab: reads BenchmarkDotNet's full JSON reports and prints compact tables.
#   pwsh -NoProfile -File analyze.ps1 -Mode pgo   (runs artifacts\pgo-run1, pgo-run2)
#   pwsh -NoProfile -File analyze.ps1 -Mode alloc (runs artifacts\alloc-run1, alloc-run2)
param([ValidateSet('pgo','alloc')] [string]$Mode = 'pgo')
$lab = $PSScriptRoot
$rows = foreach ($runDir in Get-ChildItem (Join-Path $lab 'artifacts') -Directory -Filter "$Mode-run*") {
  foreach ($file in Get-ChildItem (Join-Path $runDir.FullName 'results') -Filter '*-report-full.json') {
    $j = Get-Content $file.FullName -Raw | ConvertFrom-Json
    foreach ($b in $j.Benchmarks) {
      $job = ($b.DisplayInfo -split ': ', 2)[1] -replace '\(.*$', ''
      [pscustomobject]@{
        Run = $runDir.Name; Method = $b.Method; Params = $b.Parameters; Job = $job.Trim()
        MeanNs = $b.Statistics.Mean; ErrorNs = $b.Statistics.ConfidenceInterval.Margin
        StdDevNs = $b.Statistics.StandardDeviation; N = $b.Statistics.N
        Bytes = $b.Memory.BytesAllocatedPerOperation; Ops = $b.Memory.TotalOperations
      }
    }
  }
}
if ($Mode -eq 'pgo') {
  $rows | Group-Object Run, Method, Params | ForEach-Object {
    $off = $_.Group | Where-Object Job -eq 'TieredPGO-0'
    $on = $_.Group | Where-Object Job -eq 'PGO-default'
    [pscustomobject]@{
      Run = $off.Run; Method = $off.Method; Params = $off.Params
      'PGO-off mean ns' = [math]::Round($off.MeanNs, 3); 'off err' = [math]::Round($off.ErrorNs, 3); 'off sd' = [math]::Round($off.StdDevNs, 3)
      'PGO-on mean ns' = [math]::Round($on.MeanNs, 3); 'on err' = [math]::Round($on.ErrorNs, 3); 'on sd' = [math]::Round($on.StdDevNs, 3)
      'on/off' = [math]::Round($on.MeanNs / $off.MeanNs, 3)
    }
  } | Sort-Object Method, Params, Run | Format-Table -AutoSize | Out-String -Width 250
} else {
  $rows | Sort-Object Method, Job, Run | Select-Object Run, Method, Job, @{n='MeanNs';e={[math]::Round($_.MeanNs,2)}}, Bytes, Ops |
    Format-Table -AutoSize | Out-String -Width 250
}
