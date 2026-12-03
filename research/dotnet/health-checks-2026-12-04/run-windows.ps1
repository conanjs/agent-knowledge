# T-108, 2026-12-04: builds HcLab outside the repo, runs its health-check modes, then shows what the SDK computes
# for a container image and what `dotnet publish /t:PublishContainer` prints with no download.
# Run from PowerShell 7 in this folder:   pwsh -NoProfile -File run-windows.ps1
# nuget.config clears all package sources (no package is downloaded). The publish runs set HTTP(S)_PROXY to a closed
# local port, so the base-image request to mcr.microsoft.com fails before any byte is fetched.
# Note: never end a quoted cmd argument with a backslash (`"...\"`): cmd passes \" as a literal quote.
# $Artifacts must not exist yet (the script never deletes anything).
param([string]$Artifacts = 'D:\Company\labs-windows\round-1204\docs-b1\hc')
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$env:NuGetAudit = 'false'
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
$env:DOTNET_NOLOGO = '1'
if (Test-Path $Artifacts) { throw "$Artifacts exists already" }
cmd /c "dotnet --info > dotnet-info-windows.txt 2>&1"

# 1. Build and run the health-check modes.
cmd /c "dotnet build HcLab\HcLab.csproj -c Release --artifacts-path `"$Artifacts`" > out-build.txt 2>&1"
"exit $LASTEXITCODE" | Add-Content out-build.txt
$exe = Join-Path $Artifacts 'bin\HcLab\release\HcLab.exe'
foreach ($m in 'options', 'web', 'publisher-fast', 'publisher-default') {
    cmd /c "`"$exe`" $m > out-$m.txt 2>&1"
    "exit $LASTEXITCODE" | Add-Content "out-$m.txt"
}

# 2. What the SDK computes for the image (target ComputeContainerConfig only: no restore, no registry call).
$variants = [ordered]@{
    'default (no Container* property)'                        = @()
    'ContainerFamily=noble-chiseled'                          = @('-p:ContainerFamily=noble-chiseled')
    'ContainerFamily=noble-chiseled + InvariantGlobalization=true' = @('-p:ContainerFamily=noble-chiseled', '-p:InvariantGlobalization=true')
    'ContainerFamily=alpine'                                  = @('-p:ContainerFamily=alpine')
    'ContainerRuntimeIdentifier=linux-musl-x64'               = @('-p:ContainerRuntimeIdentifier=linux-musl-x64')
    'ContainerRuntimeIdentifier=linux-arm64'                  = @('-p:ContainerRuntimeIdentifier=linux-arm64')
    'RuntimeIdentifier=linux-x64 SelfContained=true'          = @('-p:RuntimeIdentifier=linux-x64', '-p:SelfContained=true')
    'self-contained + InvariantGlobalization=true'            = @('-p:RuntimeIdentifier=linux-x64', '-p:SelfContained=true', '-p:InvariantGlobalization=true')
    'RuntimeIdentifier=linux-x64 PublishAot=true'             = @('-p:RuntimeIdentifier=linux-x64', '-p:PublishAot=true')
    'ContainerBaseImage set + ContainerFamily=alpine'         = @('-p:ContainerBaseImage=mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled', '-p:ContainerFamily=alpine')
    'ContainerRepository=my-api ContainerImageTag=1.2.3'      = @('-p:ContainerRepository=my-api', '-p:ContainerImageTag=1.2.3')
    'ContainerRepository="My Api" (space, capitals)'          = @('-p:ContainerRepository=My Api')
}
$props = 'ContainerBaseImage', 'ContainerRepository', 'ContainerImageTag', 'ContainerRegistry', 'ContainerWorkingDirectory',
         'ContainerUser', 'ContainerRuntimeIdentifier', 'ContainerFamily', 'EnableSdkContainerSupport', 'IsPublishable'
$items = 'ContainerImageTags', 'ContainerPort', 'ContainerAppCommand', 'ContainerEnvironmentVariables', 'ContainerLabel'
$lines = @("ComputeContainerConfig, HcLab (Microsoft.NET.Sdk.Web, net10.0), SDK $(dotnet --version)")
foreach ($name in $variants.Keys) {
    $a = @('msbuild', 'HcLab\HcLab.csproj', '-t:ComputeContainerConfig', '-p:Configuration=Release', '-nologo') + $variants[$name]
    $a += $props | ForEach-Object { "-getProperty:$_" }
    $a += $items | ForEach-Object { "-getItem:$_" }
    $raw = (& dotnet @a 2>&1 | Out-String)
    $lines += ''
    $lines += "=== $name   (dotnet $($variants[$name] -join ' '))   exit $LASTEXITCODE"
    try {
        $j = $raw | ConvertFrom-Json
        foreach ($p in $props) { $lines += "  $p = '$($j.Properties.$p)'" }
        foreach ($i in $items) {
            $vals = @($j.Items.$i | ForEach-Object { if ($_.Value) { "$($_.Identity)=$($_.Value)" } else { $_.Identity } })
            if ($i -eq 'ContainerLabel') { $vals = $vals | Where-Object { $_ -notmatch '\.created=' } }  # timestamps differ per run
            $lines += "  @($i) = [$($vals -join '; ')]"
        }
    } catch { $lines += ($raw -split "`r?`n" | Where-Object { $_ }) | ForEach-Object { "  $_" } }
}
$lines | Set-Content out-container-config.txt

# 3. dotnet publish /t:PublishContainer, offline.
$env:HTTPS_PROXY = 'http://127.0.0.1:9'; $env:HTTP_PROXY = 'http://127.0.0.1:9'
"P1: dotnet publish HcLab\HcLab.csproj --os linux --arch x64 /t:PublishContainer (the docs' command)" | Set-Content out-publish-container.txt
cmd /c "dotnet publish HcLab\HcLab.csproj --os linux --arch x64 /t:PublishContainer --artifacts-path `"$Artifacts\p1`" >> out-publish-container.txt 2>&1"
"exit $LASTEXITCODE" | Add-Content out-publish-container.txt
"" | Add-Content out-publish-container.txt
"P2: the same with -p:UseAppHost=false (no linux apphost pack needed) and ContainerArchiveOutputPath (no daemon); proxy = closed port" | Add-Content out-publish-container.txt
cmd /c "dotnet publish HcLab\HcLab.csproj --os linux --arch x64 /t:PublishContainer -p:UseAppHost=false -p:ContainerArchiveOutputPath=`"$Artifacts\image\hclab.tar.gz`" --artifacts-path `"$Artifacts\p2`" >> out-publish-container.txt 2>&1"
"exit $LASTEXITCODE" | Add-Content out-publish-container.txt
$pub = Join-Path $Artifacts 'p2\publish\HcLab\release_linux-x64'
"" | Add-Content out-publish-container.txt
"P2 publish folder $pub (files at the top level):" | Add-Content out-publish-container.txt
if (Test-Path $pub) { Get-ChildItem $pub -File | ForEach-Object { "  $($_.Name)" } | Add-Content out-publish-container.txt }
"image archive folder exists: $(Test-Path (Join-Path $Artifacts 'image'))" | Add-Content out-publish-container.txt
Remove-Item Env:HTTPS_PROXY, Env:HTTP_PROXY
