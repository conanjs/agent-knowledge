# flags-windows.ps1: reads the SIMD capability flags natively on Windows x64, without running any locally built code
# (Smart App Control blocks locally built .NET assemblies on this machine). Each setting starts a fresh PowerShell 7
# process, a Microsoft-signed .NET app, with the DOTNET_* variable set, and reads the BCL properties through reflection.
# The runtime is PowerShell's own (.NET 10.0.14 for PowerShell 7.6.9), not the SDK's 10.0.12.
param([string]$Out = (Join-Path $PSScriptRoot 'phase1\flags-windows-native.txt'))
$pwsh = (Get-Process -Id $PID).Path
$read = @'
$ri = [System.Runtime.InteropServices.RuntimeInformation]
"runtime: $($ri::FrameworkDescription) $($ri::ProcessArchitecture) | $($ri::OSDescription) | PowerShell $($PSVersionTable.PSVersion)"
"env DOTNET_EnableHWIntrinsic=$env:DOTNET_EnableHWIntrinsic DOTNET_EnableAVX2=$env:DOTNET_EnableAVX2"
"Vector.IsHardwareAccelerated=$([System.Numerics.Vector]::IsHardwareAccelerated) Vector<byte>.Count=$([System.Numerics.Vector[byte]]::Count) Vector<int>.Count=$([System.Numerics.Vector[int]]::Count)"
"Vector64=$([System.Runtime.Intrinsics.Vector64]::IsHardwareAccelerated) Vector128=$([System.Runtime.Intrinsics.Vector128]::IsHardwareAccelerated) Vector256=$([System.Runtime.Intrinsics.Vector256]::IsHardwareAccelerated) Vector512=$([System.Runtime.Intrinsics.Vector512]::IsHardwareAccelerated)"
$x86 = 'X86Base','Sse','Sse2','Sse3','Ssse3','Sse41','Sse42','Popcnt','Avx','Avx2','Fma','Bmi1','Bmi2','Lzcnt','AvxVnni','Avx512F','Avx512BW','Avx512CD','Avx512DQ','Avx512Vbmi','Avx10v1'
"x86: " + (($x86 | ForEach-Object { "$_=$(([type]"System.Runtime.Intrinsics.X86.$_")::IsSupported)" }) -join ' ')
"arm: AdvSimd=$([System.Runtime.Intrinsics.Arm.AdvSimd]::IsSupported)"
'@
$settings = @(
  @{ Name = 'default'; Vars = @{} },
  @{ Name = 'DOTNET_EnableAVX2=0'; Vars = @{ DOTNET_EnableAVX2 = '0' } },
  @{ Name = 'DOTNET_EnableHWIntrinsic=0'; Vars = @{ DOTNET_EnableHWIntrinsic = '0' } }
)
New-Item -ItemType Directory -Force (Split-Path $Out) | Out-Null
$lines = @("# $(Get-Date -Format o) flags-windows.ps1; CPU: $((Get-CimInstance Win32_Processor).Name)")
foreach ($s in $settings) {
  foreach ($k in $s.Vars.Keys) { Set-Item "env:$k" $s.Vars[$k] }
  $lines += "== $($s.Name)"
  $lines += & $pwsh -NoProfile -NonInteractive -Command $read 2>&1 | ForEach-Object { "$_" }
  foreach ($k in $s.Vars.Keys) { Remove-Item "env:$k" }
}
$lines | Set-Content -Encoding utf8 $Out
$lines
