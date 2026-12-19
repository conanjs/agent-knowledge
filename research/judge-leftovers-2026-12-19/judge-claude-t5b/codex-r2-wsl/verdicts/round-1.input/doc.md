# Judge input: Re-judge of commit eff797f4 (Codex round 2), wsl2-docker-disk-reclaim.md: the three changed lines (22, 84, 114) and the changed [^space] References entry (HEAD e7f66f6f)

This file holds excerpts of 1 docs of the knowledge base, so that one judge can check the passages written or rewritten in them since an earlier judge round: for each doc, the lines that changed, under their own `## ` heading (prefixed with the doc's id), the header rows of the table a line sits in, and the References entries those lines cite. Lines left out are marked "…". Footnote labels start with the doc's id (`[^D1-…]`, probe labels excepted). Sections, tables and lists here are excerpts, so they are not complete. `claims.json` lists the claims to ground, each with its doc and line.

## [D1] WSL 2 and Docker Desktop disk-space reclamation
Doc D1: `knowledge/windows/storage/wsl2-docker-disk-reclaim.md` · type: how-to · status: draft · applies-to: ["Windows 11", "WSL 3.0.5.0 (Ubuntu-24.04 lab)", "Docker Desktop WSL 2 backend"]

## [D1] Goal & prerequisites
…
Plan downtime and a backup on a drive with enough free space. DiskPart's `compact vdisk` and `Optimize-VHD` require the disk detached or attached read-only ✅[^D1-compact][^D1-optimize]. The Docker branch below is a procedure assembled from official disk-tool and Docker backup documentation; it was **not run** in the local lab. No Docker shrinkage is claimed.

## [D1] Steps
…
5. **For Docker's data disk, stop Desktop and use one Windows disk tool.** Fully quit Docker Desktop, close WSL terminals and run `wsl --shutdown` again. Back up the disk if you did not already. Open **PowerShell as Administrator** for the following branch. DiskPart requires membership in the local Administrators group or a group with similar permissions; Microsoft's WSL disk-space procedure opens it from Command Prompt with admin privileges ✅[^D1-diskpart][^D1-space]. Reassign `$dockerDisk` to the confirmed path in this new shell.

## [D1] Troubleshooting
| Symptom | Cause or limit | Action |
|---|---|---|
…
| Disk is busy | DiskPart's `compact vdisk` and `Optimize-VHD` require detached or read-only state ✅[^D1-compact][^D1-optimize] | Quit Desktop, stop WSL, close disk tools, and retry only after finding the holder. |

## References

### D1: `windows/storage/wsl2-docker-disk-reclaim.md`
- [How to manage WSL disk space](https://learn.microsoft.com/en-us/windows/wsl/disk-space) — Microsoft, living. Rank 1. Backs: filesystem capacity, registry disk lookup and admin Command Prompt for DiskPart. [^D1-space]
- [compact vdisk](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/compact-vdisk) — Microsoft, 2024. Rank 1. Backs: dynamic disks, selection and detached/read-only requirement. [^D1-compact]
- [Optimize-VHD](https://learn.microsoft.com/en-us/powershell/module/hyper-v/optimize-vhd) — Microsoft, living. Rank 1. Backs: Hyper-V module, modes, fallback and possible no-op. [^D1-optimize]
- [diskpart](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/diskpart) — Microsoft, living. Rank 1. Backs: administrative privileges and disk-tool context. [^D1-diskpart]
