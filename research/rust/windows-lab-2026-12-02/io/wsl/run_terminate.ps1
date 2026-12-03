# T-77, second method: `wsl --terminate` on a dedicated WSL 2 distro (rustcrash, imported from debian:trixie-slim)
# while i12_crash_replace writes to its own ext4 disk; then start the distro again and check the file.
# The kernel log is read before and after, to see what the terminate did to the distro's file system.
param([int]$Trials = 5)
$env:WSL_UTF8 = 1
$bin = '/mnt/d/Company/labs-windows/rust/io/i12_crash_replace'
$tmp = Join-Path $PSScriptRoot 'writer.out'
foreach ($mode in 'in_place', 'rename_nosync', 'atomic') {
  foreach ($t in 1..$Trials) {
    wsl -d rustcrash -- $bin init /root/crash | Out-Null
    $dev = (wsl -d rustcrash -- findmnt -no SOURCE /).Trim()
    $mark = [int](wsl -d rustcrash -- sh -c 'dmesg | wc -l').Trim()
    Remove-Item $tmp -ErrorAction SilentlyContinue
    $p = Start-Process wsl -ArgumentList "-d rustcrash -- $bin $mode /root/crash" -RedirectStandardOutput $tmp -NoNewWindow -PassThru
    for ($i = 0; $i -lt 100 -and -not ((Test-Path $tmp) -and (Select-String -Path $tmp -Pattern 'started' -Quiet)); $i++) { Start-Sleep -Milliseconds 100 }
    $d = Get-Random -Minimum 1 -Maximum 5
    Start-Sleep -Seconds $d
    wsl --terminate rustcrash | Out-Null
    $p.WaitForExit(10000) | Out-Null
    $last = (Get-Content $tmp | Select-String -Pattern '^(durable|written) ' | Select-Object -Last 1)
    $check = (wsl -d rustcrash -- $bin check /root/crash).Trim()
    $newdev = (wsl -d rustcrash -- findmnt -no SOURCE /).Trim()
    $klog = wsl -d rustcrash -- sh -c "dmesg | tail -n +$($mark + 1) | grep -E 'EXT4-fs \(sd[a-z]+\)' | sed 's/^\[ *[0-9.]*\] //' | sort | uniq -c"
    "trial $t mode=${mode}: terminated $d s after the writer started; last writer line: '$last'; root device before $dev, after $newdev"
    "  $check"
    $klog | ForEach-Object { "  kernel: $($_.Trim())" }
  }
}
