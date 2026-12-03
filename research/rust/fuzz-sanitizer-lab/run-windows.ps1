# Lab steps on Windows 11 x64 native (MSVC host), one at a time:
#   pwsh -File run-windows.ps1 <step>
# Every output goes to out\win-<step>.txt. Fuzz runs are capped.
param([Parameter(Mandatory)] [string] $Step)
$ErrorActionPreference = 'Continue'
$env:Path = "$env:USERPROFILE\.cargo\bin;$env:Path"
$env:CARGO_TERM_COLOR = 'never'
$N = 'nightly-2026-12-02'
$T = 'x86_64-pc-windows-msvc'
$Lab = $PSScriptRoot
$Out = Join-Path $Lab "out\win-$Step.txt"
# The MSVC AddressSanitizer runtime (VS Build Tools, "C++ AddressSanitizer" component)
$AsanBin = Get-ChildItem "${env:ProgramFiles(x86)}\Microsoft Visual Studio\*\BuildTools\VC\Tools\MSVC\*\bin\Hostx64\x64\clang_rt.asan_dynamic-x86_64.dll" |
    Select-Object -First 1 | ForEach-Object DirectoryName

function Invoke-Logged([string] $Exe, [string[]] $ArgList) {
    "`$ $Exe $($ArgList -join ' ')"
    & $Exe @ArgList 2>&1 | ForEach-Object { "$_" }
    "exit=$LASTEXITCODE"
}

& {
switch ($Step) {
  '01-supported-sanitizers' {
    foreach ($t in 'x86_64-pc-windows-msvc', 'x86_64-unknown-linux-gnu', 'aarch64-pc-windows-msvc') {
      "== $t"
      $json = rustc +$N -Zunstable-options --print target-spec-json --target $t | ConvertFrom-Json
      "supported-sanitizers: $($json.'supported-sanitizers' -join ', ')"
    }
  }
  '02-asan-dll' {
    # Every copy of the MSVC AddressSanitizer runtime DLL under the Build Tools.
    Get-ChildItem "${env:ProgramFiles(x86)}\Microsoft Visual Studio\*\BuildTools\VC\Tools\MSVC\*\bin\*\*\clang_rt.asan_dynamic-x86_64.dll" |
        ForEach-Object { $_.FullName }
  }
  '10-asan' {
    Set-Location "$Lab\sanlab"
    $env:CARGO_TARGET_DIR = "$Lab\_wintarget\asan"
    $env:RUSTFLAGS = '-Zsanitizer=address'
    "ASan runtime folder: $AsanBin"
    '=== heap_oob, MSVC ASan DLL folder not on PATH'
    Invoke-Logged cargo "+$N", 'run', '-q', '--target', $T, '--bin', 'heap_oob'
    $env:Path = "$AsanBin;$env:Path"
    '=== with the folder on PATH, without -Zbuild-std'
    foreach ($b in 'heap_oob', 'use_after_free') {
      Invoke-Logged cargo "+$N", 'run', '-q', '--target', $T, '--bin', $b
      Invoke-Logged cargo "+$N", 'run', '-q', '--target', $T, '--bin', $b, 'ok'
    }
  }
  '11-asan-build-std' {
    Set-Location "$Lab\sanlab"
    $env:CARGO_TARGET_DIR = "$Lab\_wintarget\asan-std"
    $env:RUSTFLAGS = '-Zsanitizer=address'
    $env:Path = "$AsanBin;$env:Path"
    foreach ($b in 'heap_oob', 'use_after_free') {
      Invoke-Logged cargo "+$N", 'run', '-q', '-Zbuild-std', '--target', $T, '--bin', $b
    }
  }
  '12-tsan' {
    Set-Location "$Lab\sanlab"
    $env:CARGO_TARGET_DIR = "$Lab\_wintarget\tsan"
    $env:RUSTFLAGS = '-Zsanitizer=thread'
    Invoke-Logged cargo "+$N", 'build', '-q', '-Zbuild-std', '--target', $T, '--bin', 'data_race'
    Invoke-Logged cargo "+$N", 'build', '-q', '--target', $T, '--bin', 'data_race'
  }
  '13-other-sanitizers' {
    Set-Location "$Lab\sanlab"
    foreach ($s in 'leak', 'memory') {
      $env:CARGO_TARGET_DIR = "$Lab\_wintarget\$s"
      $env:RUSTFLAGS = "-Zsanitizer=$s"
      Invoke-Logged cargo "+$N", 'build', '-q', '-Zbuild-std', '--target', $T, '--bin', 'heap_oob'
    }
  }
  '20-plain' {
    Set-Location "$Lab\sanlab"
    $env:CARGO_TARGET_DIR = "$Lab\_wintarget\plain"
    foreach ($b in 'heap_oob', 'use_after_free', 'data_race') {
      Invoke-Logged cargo "+$N", 'run', '-q', '--bin', $b
    }
  }
  '30-cargo-fuzz-install' {
    Invoke-Logged cargo 'install', 'cargo-fuzz', '--version', '0.13.2', '--locked'
    Invoke-Logged cargo 'fuzz', '--version'
  }
  '31-fuzz-no-asan-path' {
    Set-Location "$Lab\fuzzlab"
    Invoke-Logged cargo "+$N", 'fuzz', 'run', '--target-dir', "$Lab\_wintarget\fuzz", 'decode', '--', '-runs=0'
  }
  '32-fuzz-run' {
    Set-Location "$Lab\fuzzlab"
    $env:Path = "$AsanBin;$env:Path"
    $corpus = "$Lab\_wintarget\corpus-decode"; $art = "$Lab\out\win-artifacts-decode\"
    Remove-Item -Recurse -Force $corpus, $art -ErrorAction SilentlyContinue
    New-Item -ItemType Directory -Force $corpus, $art | Out-Null
    Invoke-Logged cargo "+$N", 'fuzz', 'run', '--target-dir', "$Lab\_wintarget\fuzz", 'decode', $corpus, '--',
        '-max_total_time=60', '-seed=1', "-artifact_prefix=$art"
    Get-ChildItem $art | ForEach-Object { "$($_.Name) $($_.Length) bytes: $([System.Text.Encoding]::ASCII.GetString([IO.File]::ReadAllBytes($_.FullName)))" }
  }
  '33-fuzz-reproduce-tmin' {
    Set-Location "$Lab\fuzzlab"
    $env:Path = "$AsanBin;$env:Path"
    # The Windows run saved no artifact (see 32), so reproduce the Linux crash file.
    $crash = Get-ChildItem "$Lab\fuzzlab\fuzz\artifacts\decode\crash-*" | Select-Object -First 1
    Invoke-Logged cargo "+$N", 'fuzz', 'run', '--target-dir', "$Lab\_wintarget\fuzz", 'decode', $crash.FullName
    Invoke-Logged cargo "+$N", 'fuzz', 'run', '--target-dir', "$Lab\_wintarget\fuzz", '--features', 'fixed', 'decode', $crash.FullName
    $long = "$Lab\_wintarget\long-crash"
    [IO.File]::WriteAllBytes($long, [Text.Encoding]::ASCII.GetBytes('name=demo; path=C:\temp; tail=\x4'))
    Invoke-Logged cargo "+$N", 'fuzz', 'tmin', '--target-dir', "$Lab\_wintarget\fuzz", 'decode', $long
    # The same for a bug that ASan, not a panic, reports: an odd-length input to `pairs`.
    $odd = "$Lab\_wintarget\odd-input"
    [IO.File]::WriteAllBytes($odd, [Text.Encoding]::ASCII.GetBytes('0123456789abcdefghijklmnopqrstuvwxy'))
    Invoke-Logged cargo "+$N", 'fuzz', 'tmin', '--target-dir', "$Lab\_wintarget\fuzz", 'pairs', $odd
    Get-ChildItem "$Lab\fuzzlab\fuzz\artifacts\pairs" -ErrorAction SilentlyContinue | ForEach-Object { "artifact: $($_.Name) $($_.Length) bytes" }
  }
  '35-fuzz-pairs' {
    Set-Location "$Lab\fuzzlab"
    $env:Path = "$AsanBin;$env:Path"
    $corpus = "$Lab\_wintarget\corpus-pairs"; $art = "$Lab\out\win-artifacts-pairs\"
    Remove-Item -Recurse -Force $corpus, $art -ErrorAction SilentlyContinue
    New-Item -ItemType Directory -Force $corpus, $art | Out-Null
    Invoke-Logged cargo "+$N", 'fuzz', 'run', '--target-dir', "$Lab\_wintarget\fuzz", 'pairs', $corpus, '--',
        '-max_total_time=60', '-seed=1', "-artifact_prefix=$art"
    Get-ChildItem $art | ForEach-Object { "artifact: $($_.Name) $($_.Length) bytes" }
  }
  '40-miri' {
    Set-Location "$Lab\sanlab"
    $env:CARGO_TARGET_DIR = "$Lab\_wintarget\miri"
    Invoke-Logged cargo "+$N", 'miri', 'setup'
    foreach ($b in 'heap_oob', 'use_after_free', 'data_race') {
      Invoke-Logged cargo "+$N", 'miri', 'run', '-q', '--bin', $b
    }
  }
  default { "unknown step $Step"; exit 2 }
}
} *>&1 | Tee-Object -FilePath $Out
