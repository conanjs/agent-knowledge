# build-native.ps1: builds the timing probes and the BenchmarkDotNet suite natively on Windows (Release), for
# run-phase2-native.ps1. Needs Smart App Control off (locally built code must start). Keeps every native output apart
# from the container builds: probes -> out-native\<probe>\, BenchmarkDotNet -> bdn-native\ (a copy of bdn\ sources),
# NuGet packages -> nuget-packages-win\. The container files (out\, bdn\bin, bdn\obj, nuget-packages\) are not touched.
$ErrorActionPreference = 'Stop'
$lab = $PSScriptRoot
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'; $env:DOTNET_NOLOGO = 'true'
$env:NUGET_PACKAGES = Join-Path $lab 'nuget-packages-win'
dotnet --info | Select-Object -First 12
foreach ($p in 'simd', 'count', 'pnse', 'pingpong', 'expr') {
  "== build $p"
  dotnet build -c Release "$lab\probes\$p\$p.cs" -o "$lab\out-native\$p" -nologo -v q
  if ($LASTEXITCODE -ne 0) { throw "build $p failed" }
}
"== copy bdn sources to bdn-native and build"
New-Item -ItemType Directory -Force "$lab\bdn-native" | Out-Null
Copy-Item "$lab\bdn\*.cs", "$lab\bdn\Bench.csproj" "$lab\bdn-native\" -Force
dotnet build -c Release "$lab\bdn-native\Bench.csproj" -nologo -v q
if ($LASTEXITCODE -ne 0) { throw 'build bdn failed' }
"== packages: $((Get-ChildItem $env:NUGET_PACKAGES -Directory).Count) folders in $env:NUGET_PACKAGES"
