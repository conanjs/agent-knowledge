# Lab folder `round-1203\r1-t106`: the files not already in `..` (T-106)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\r1-t106\`, the Windows lab folder of tracker item T-106 (the ASP.NET Core authentication and authorization doc), byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included.

Backs: `knowledge/dotnet/app-model/authentication-and-authorization.md`. Runs: 2026-12-03, Windows 11 x64 native, .NET 10.0.12 (SDK 10.0.401).

| File | What it is |
|---|---|
| `out.tar.gz` (2 files, 49 KB unpacked) | `out/run1.txt` and `out/run2.txt`: two native runs of `authlab.cs` before the one committed as `../out/authlab-windows-native.txt`. They differ from each other only in the random loopback port in the `Location` headers |

How to re-run: `../run-native.ps1` (see `../README.md`).

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `nuget/` (175 files, 23 MB) | NuGet package cache | `dotnet run` of the lab with `NUGET_PACKAGES=<lab>/nuget` |
| `src/` | Same files as `..` (already in the repository) | — |
