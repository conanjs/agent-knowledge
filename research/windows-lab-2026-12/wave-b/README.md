# Wave B: the native timing runs on a quiet machine (2026-12-02, evening)

Copied on 2026-12-03 from the top of `D:\Company\labs-windows\`, byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included.

Wave B ran the native Windows timing runs prepared during the native rerun (`../briefs/NATIVE-BRIEF.md`) one after another, alone on the machine: 2026-12-02, 17:24 to 18:23 UTC (2026-12-03 00:24 to 01:23 UTC+7, as `wave-b.log` records). Each driver has its own quiet-machine check before every run; `wave-b.ps1` only orders them and logs the times.

| File | Step | Where the results are recorded |
|---|---|---|
| `wave-b.ps1` | The driver: one `Step` per lab, each writing `wave-b-<step>.txt` | — |
| `wave-b.log` | Start and end time and exit code of each step (all exit 0) | — |
| `wave-b-rust-t79.txt` | T-79, Rust synchronization timings (`rust\native\sync\run_wave_b_native.ps1`) | `research/rust/windows-lab-2026-12-02/` |
| `wave-b-python-t88.txt` | T-88, Python quiet native runs (`python\quiet_native.ps1`) | `research/python/best-practices-lab/windows-lab-2026-12-02/` |
| `wave-b-nest-probes.txt` | NestJS timing probes (`nest-timing\`) | `research/nestjs/review-lab-2026-12-02/` (`timing-windows-native-2026-12-03.txt`) and `windows-lab-nest-timing/` there |
| `wave-b-dotnet-t90-t91.txt` | T-90 and T-91, .NET native timing pass 1 (`dotnet-timing\run-phase2-native.ps1`) | `research/dotnet/windows-lab-2026-12-02/dotnet-timing/` (`results/phase2-native-20261203-004557/`) |

Already in the repository, byte for byte, so not copied again:

- `wave-b-go-p6.txt` is `research/_audit/windows-review-2026-12-02/go-followup-lab/out/p6-bench-native.txt`;
- `wave-b-java-t64-current.txt` is `research/java/service-practices/out/jmh-win64-2026-12-02.txt`;
- `wave-b-java-t64-baseline.txt` is `research/java/service-practices/out/jmh-win64-2026-12-02-earlier-settings.txt`.

How to re-run: `pwsh -File wave-b.ps1` on the lab machine, with every lab folder it names in place and nothing else running (it writes to `D:\Company\labs-windows\`).

Left out: nothing.
