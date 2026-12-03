# Wave B: native Windows timing runs, one after another, on a quiet machine (2026-12-03).
# Each driver below has its own quiet-machine check before every run; this script only orders them and logs times.
$ErrorActionPreference = 'Continue'
$log = 'D:\Company\labs-windows\wave-b.log'
function Step($name, [scriptblock]$body) {
  "$(Get-Date -Format o) START $name" | Tee-Object -FilePath $log -Append
  & $body *>&1 | Out-File -FilePath "D:\Company\labs-windows\wave-b-$name.txt" -Encoding utf8
  "$(Get-Date -Format o) END   $name exit=$LASTEXITCODE" | Tee-Object -FilePath $log -Append
}
Remove-Item Env:NoDefaultCurrentDirectoryInExePath -ErrorAction SilentlyContinue

Step 'rust-t79' { pwsh -NoProfile -File D:\Company\labs-windows\rust\native\sync\run_wave_b_native.ps1 }
Step 'java-t64-current' { pwsh -NoProfile -File D:\Company\labs-windows\native-java\scripts\t64-native.ps1 current D:\Company\labs-windows\native-java\t64\quiet-current.txt }
Step 'java-t64-baseline' { pwsh -NoProfile -File D:\Company\labs-windows\native-java\scripts\t64-native.ps1 baseline D:\Company\labs-windows\native-java\t64\quiet-baseline.txt }
Step 'go-p6' {
  $env:Path = "$env:LOCALAPPDATA\Programs\go-lab\1.27.4\bin;$env:Path"; $env:GOTOOLCHAIN = 'local'
  Push-Location D:\Company\ak-wt\pr51-go\research\_audit\windows-review-2026-12-02\go-followup-lab\p6
  go test -run '^$' -bench . -count 10 -benchtime 1s
  Pop-Location
}
Step 'nest-probes' {
  $node = "$env:LOCALAPPDATA\Programs\node-lab\24.22.1\node.exe"
  Push-Location D:\Company\labs-windows\nest-timing\concurrency
  '== probe-blocking'; & $node dist\probe-blocking.js
  '== probe-scope-cost'; & $node dist\probe-scope-cost.js
  Pop-Location
  Push-Location D:\Company\labs-windows\nest-timing\fundamentals
  '== scopes/probe-cost'; & $node dist\scopes\probe-cost.js
  Pop-Location
}
Step 'python-t88' { pwsh -NoProfile -File D:\Company\labs-windows\python\quiet_native.ps1 }
Step 'dotnet-t90-t91' { pwsh -NoProfile -File D:\Company\labs-windows\dotnet-timing\run-phase2-native.ps1 }
"$(Get-Date -Format o) ALL DONE" | Tee-Object -FilePath $log -Append
