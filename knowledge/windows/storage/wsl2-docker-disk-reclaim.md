---
schema: knowledge-doc/v1
type: how-to
topic: windows/storage
status: draft
applies-to: ["Windows 11", "WSL 3.0.5.0 (Ubuntu-24.04 lab)", "Docker Desktop WSL 2 backend"]
last-verified: 2026-12-19
last-updated: 2026-12-19
tags: [wsl2, docker-desktop, storage, vhdx, compaction]
ranked-sources: true
---

# WSL 2 and Docker Desktop disk-space reclamation

## Summary
**TL;DR:** Reclaim space in two stages: remove unwanted data inside Linux or Docker, then compact the stopped virtual disk if Windows still needs the space. A dynamically expanding virtual hard disk grows with writes but does not automatically shrink with file deletion ✅[^compact].
**Use this when:** Windows is short of disk space after deleting Linux files, container images or build cache.

## Goal & prerequisites
Use Windows PowerShell. WSL means Windows Subsystem for Linux; WSL 2 stores a distribution's filesystem in a virtual hard disk (VHD), normally an `ext4.vhdx` file ✅[^space]. Think of the disk as a suitcase: deleting files empties it; compaction tries to fold the suitcase smaller.

Plan downtime and a backup on a drive with enough free space. DiskPart's `compact vdisk` and `Optimize-VHD` require the disk detached or attached read-only ✅[^compact][^optimize]. The Docker branch below is a procedure assembled from official disk-tool and Docker backup documentation; it was **not run** in the local lab. No Docker shrinkage is claimed.

## Steps
1. **Identify and measure the target.** Use the exact distribution name reported by `wsl --list --verbose`; `wsl --version` reports the installed WSL components ✅[^commands]. For example:

   ```powershell
   wsl --version
   wsl --list --verbose
   wsl -d Ubuntu-24.04 -- df -h /
   $distroDisk = (Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Lxss' |
     Where-Object { $_.GetValue('DistributionName') -eq 'Ubuntu-24.04' }).GetValue('BasePath') + '\ext4.vhdx'
   Get-Item -LiteralPath $distroDisk | Select-Object FullName,Length
   ```

   Microsoft documents the registry lookup and checking Linux filesystem capacity; Linux's displayed capacity is the virtual disk's capacity, which may exceed the host's available space ✅[^space]. Record the Windows file length before and after using the same command.

   For Docker Desktop, confirm the configured data location in **Settings → Resources → Advanced**. Its default WSL engine data directory is under `%LOCALAPPDATA%\Docker\wsl` ✅[^backend]. The documented WSL backup disk path is the following; use the configured path if yours differs ✅[^backup]:

   ```powershell
   $dockerDisk = Join-Path $env:LOCALAPPDATA 'Docker\wsl\disk\docker_data.vhdx'
   Get-Item -LiteralPath $dockerDisk | Select-Object FullName,Length
   docker system df -v
   ```

   `docker system df -v` gives detailed Docker daemon disk usage; it is a separate measurement from the Windows disk file length ✅[^df].

2. **Back up before deleting data or compacting.** Save work and stop applications writing to the distribution. Export a distribution snapshot, for example to an existing backup directory on `E:` (replace this drive and directory with yours); WSL exports tar by default ✅[^commands]:

   ```powershell
   wsl --terminate Ubuntu-24.04
   wsl --export Ubuntu-24.04 E:\Backups\Ubuntu-24.04-2026-12-19.tar
   ```

   For Docker, back up important volumes separately; a container image does not include mounted-volume data. For a whole-disk backup, fully quit Docker Desktop first, then copy the configured `docker_data.vhdx` to a safe location ✅[^backup]. Example after quitting Docker Desktop:

   ```powershell
   wsl --shutdown
   Copy-Item -LiteralPath $dockerDisk -Destination 'E:\Backups\docker_data-2026-12-19.vhdx'
   ```

   `wsl --shutdown` stops all distributions and the WSL 2 utility virtual machine, so arrange downtime for other WSL work too ✅[^commands]. Keep the backup outside the disk being reclaimed. Confirm it exists and has a plausible nonzero length before continuing.

3. **Remove only data you no longer need.** In Ubuntu, start the distribution and remove selected disposable files with the tool that owns them; inspect `df -h /` again. This guide deliberately gives no blanket deletion command.

   For Docker, start Desktop again and inspect `docker system df -v`. If the listed unused resources are disposable, run:

   ```powershell
   docker system prune
   ```

   Expect a confirmation prompt listing stopped containers, unused networks, dangling images and unused build cache, followed by a reclaimed-space report if you confirm. Default pruning keeps volumes; `-a` broadens image deletion and `--volumes` adds anonymous-volume pruning, so omit them unless you have reviewed those losses ✅[^prune]. Pruning deletes data; compaction cannot undo it.

4. **Compact the Ubuntu distribution disk.** Save and close Linux work again. In the supplied Windows 11 Pro lab with WSL 3.0.5.0, the following sequence succeeded from a normal, non-elevated PowerShell session: termination printed nothing, and the disk shrank from 27.53 GB to 4.18 GB after compaction; Linux had shown 3.6 GB used ✅[^lab].

   ```powershell
   wsl --terminate Ubuntu-24.04
   wsl --manage Ubuntu-24.04 --compact
   Get-Item -LiteralPath $distroDisk | Select-Object FullName,Length
   ```

   Check `wsl --help` on your installation before using `--compact`. The command's evidence here is that one versioned lab, not a promise for older WSL releases. The official commands page directs readers to local help for the full command list ✅[^commands].

5. **For Docker's data disk, stop Desktop and use one Windows disk tool.** Fully quit Docker Desktop, close WSL terminals and run `wsl --shutdown` again. Back up the disk if you did not already. Open **PowerShell as Administrator** for the following branch. DiskPart requires membership in the local Administrators group or a group with similar permissions; Microsoft's WSL disk-space procedure opens it from Command Prompt with admin privileges ✅[^diskpart][^space]. Reassign `$dockerDisk` to the confirmed path in this new shell.

   **Option A: Hyper-V PowerShell module available.** Microsoft's `Optimize-VHD` requires an unattached or read-only disk. This documented command requests Full compaction; for a detached VHDX it falls back to Prezeroed mode, which may reclaim less space. A successful operation can leave the file size unchanged ✅[^optimize]. Adapt the documented example:

   ```powershell
   $dockerDisk = Join-Path $env:LOCALAPPDATA 'Docker\wsl\disk\docker_data.vhdx'
   Get-Command Optimize-VHD
   Optimize-VHD -Path $dockerDisk -Mode Full
   ```

   **Option B: DiskPart.** Run `diskpart` in the elevated shell. At its prompt, substitute your verified absolute path in the example below. Select the disk, compact it while detached, and exit. Microsoft requires a selected dynamically expanding disk that is detached or read-only ✅[^compact]:

   ```text
   select vdisk file="C:\Users\YOUR_NAME\AppData\Local\Docker\wsl\disk\docker_data.vhdx"
   compact vdisk
   exit
   ```

   Expect successful selection and completion, or stop on an error; do not proceed with another disk or attach it writable to bypass a lock. Both Docker compaction options above are **documentation-only, not locally executed**. They are generic Windows disk-tool procedures, not a Docker guarantee of reclaimed bytes.

## Verify
1. Before restarting Docker, repeat `Get-Item -LiteralPath $dockerDisk | Select-Object FullName,Length`; compare with step 1. For Ubuntu, compare `$distroDisk` the same way. A smaller length is the expected sign of file shrinkage; Microsoft's tool can succeed without shrinking a disk ✅[^optimize].
2. Start Ubuntu and run `wsl -d Ubuntu-24.04 -- df -h /`. Expect a mounted root filesystem with the files you kept; the Linux capacity figure is not a Windows disk-space measurement ✅[^space]. Inspect a known retained project or file as a separate integrity check.
3. Restart Docker Desktop and run `docker system df -v`. Expect the daemon's usage table; check that images and volumes you intended to retain are still listed ✅[^df]. Start an existing retained application and check its data before deleting the backup.

## Troubleshooting
| Symptom | Cause or limit | Action |
|---|---|---|
| `--compact` is unavailable | Only WSL 3.0.5.0 was tested here ✅[^lab] | Check local `wsl --help`; do not assume another version supports this option. |
| Docker file is still large | In the lab it was 15.3 GB and not sparse; Docker reported about 11 GB of objects, and no compaction ran ✅[^lab] | Separate retained data from reclaimable data; compare before/after instead of promising the Ubuntu result. |
| Disk is busy | DiskPart's `compact vdisk` and `Optimize-VHD` require detached or read-only state ✅[^compact][^optimize] | Quit Desktop, stop WSL, close disk tools, and retry only after finding the holder. |
| `Optimize-VHD` is unavailable | It belongs to the Hyper-V module ✅[^optimize] | Use DiskPart in an elevated shell, or stop and arrange the required tools. |
| Tool succeeds but size stays the same | Microsoft explicitly permits success with no size reduction ✅[^optimize] | Retain the backup and check actual usage; do not delete more data merely to match the lab's numbers. |

## Rollback
Treat backup as a prerequisite, not an optional cleanup. Never compact a writable, in-use disk ✅[^compact][^optimize]. If Ubuntu needs recovery, preserve the current disk and import the saved tar under a **new** distribution name and empty install directory, for example `wsl --import Ubuntu-Recovery E:\WSL\Ubuntu-Recovery E:\Backups\Ubuntu-24.04-2026-12-19.tar --version 2`; Microsoft documents importing a tar as a new distribution ✅[^commands]. Do not unregister the original as a recovery experiment.

For Docker recovery, follow its backup guide: after reinstalling Desktop, restore the backed-up VHDX to the same backend location; the whole-disk backup requires Desktop fully stopped ✅[^backup]. Preserve a copy of the current disk before replacement. Pruned data requires a backup from before pruning.

## Takeaways
- Measure Linux/Docker usage and the Windows file separately.
- Back up before pruning, and stop disk users before compaction.
- Use the Ubuntu lab as a versioned example; verify Docker compaction independently.

## Verification status
- Verified: 28 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19

## References
- [Basic commands for WSL](https://learn.microsoft.com/en-us/windows/wsl/basic-commands) — Microsoft, living. Rank 1. Backs: list, version, terminate, shutdown, export, import and help. [^commands]
- [How to manage WSL disk space](https://learn.microsoft.com/en-us/windows/wsl/disk-space) — Microsoft, living. Rank 1. Backs: filesystem capacity, registry disk lookup and admin Command Prompt for DiskPart. [^space]
- [Docker Desktop WSL 2 backend on Windows](https://docs.docker.com/desktop/features/wsl/) — Docker, living. Rank 1. Backs: data location and settings. [^backend]
- [docker system df](https://docs.docker.com/reference/cli/docker/system/df/) — Docker, living. Rank 1. Backs: detailed daemon disk usage. [^df]
- [docker system prune](https://docs.docker.com/reference/cli/docker/system/prune/) — Docker, living. Rank 1. Backs: deletion scope, prompt and options. [^prune]
- [How to back up and restore your Docker Desktop data](https://docs.docker.com/desktop/settings-and-maintenance/backup-and-restore/) — Docker, living. Rank 1. Backs: volumes, stopped-disk backup, WSL disk path and restore. [^backup]
- [compact vdisk](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/compact-vdisk) — Microsoft, 2024. Rank 1. Backs: dynamic disks, selection and detached/read-only requirement. [^compact]
- [Optimize-VHD](https://learn.microsoft.com/en-us/powershell/module/hyper-v/optimize-vhd) — Microsoft, living. Rank 1. Backs: Hyper-V module, modes, fallback and possible no-op. [^optimize]
- [diskpart](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/diskpart) — Microsoft, living. Rank 1. Backs: administrative privileges and disk-tool context. [^diskpart]
- `research/windows/wsl-disk-reclaim-2026-12-19/README.md` — local run, 2026-12-19: Windows 11 Pro build 26300, WSL 3.0.5.0; Ubuntu compaction observed, Docker compaction not run. [^lab]
- `research/windows/wsl-disk-reclaim-2026-12-19/sources.json` — URL-to-saved-page index from fetch-source.mjs, fetched 2026-12-19.

## Related
- `windows/containers/windows-containers-and-wsl.md` — WSL and Windows container architecture.
- `windows/storage/ntfs-and-io.md` — Windows file sharing and storage.
