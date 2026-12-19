# WSL 2 and Docker Desktop disk reclaim run (2026-12-19)

One run on V's Windows 11 Pro machine (build 26300) on 2026-12-19, by the Claude Code coordinator session, after a lab had deleted about 25 GB of data inside the WSL Ubuntu distribution and in Docker.

## Environment

- WSL 3.0.5.0 (`wsl --version`), distribution `Ubuntu-24.04`.
- Docker Desktop with the WSL 2 backend; its data disk is `%LOCALAPPDATA%\Docker\wsl\disk\docker_data.vhdx`.

## What ran and what it showed

| Step | Command | Result |
|---|---|---|
| 1 | `wsl --terminate Ubuntu-24.04` | The distribution stopped (no output). |
| 2 | `wsl --manage Ubuntu-24.04 --compact` (normal user, not elevated) | Succeeded without administrator rights. The distribution's `ext4.vhdx` shrank from 27.53 GB to 4.18 GB on the Windows side; inside the distribution `df` had shown 3.6 GB used. |
| 3 | `fsutil sparse queryflag <path to docker_data.vhdx>` | The file is not sparse. Size 15.3 GB; `docker system df` reported about 11 GB of images, volumes and build cache. |
| 4 | Compact `docker_data.vhdx` | Not run. The file is not a WSL distribution, so `wsl --manage <distro> --compact` does not apply; `Optimize-VHD` (Hyper-V module) or `diskpart` `compact vdisk` need an elevated shell with Docker Desktop stopped, and the session had no administrator rights. |

## Limits

- One run, one machine, one WSL version; sizes are as Windows Explorer and `Get-Item` reported them.
- The Docker step is documented from official docs only; nothing here shows its result.
