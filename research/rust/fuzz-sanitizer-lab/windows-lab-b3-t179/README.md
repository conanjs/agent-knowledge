# Lab folder `round-1203\b3-t179`: the seccomp working files (T-179)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\b3-t179\`, the lab folder of tracker item T-179 (ThreadSanitizer in a container without the ASLR workaround), byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full.

Backs: `knowledge/rust/best-practices/fuzzing-and-sanitizers.md` (step 11, Verify, Troubleshooting) and steps 46 to 48 of `../README.md`. The profile the runs used is `../seccomp/default-plus-addr-no-randomize.json`; the run outputs are `../out/linux-46-*.txt` to `linux-48-*.txt`.

| File | What it is |
|---|---|
| `docker-29.9.2-default.json` | Docker Engine 29.9.2's default seccomp profile, the base of the lab profile |
| `rule.txt` | The one rule added to it: allow `personality(0x0040000)` (`ADDR_NO_RANDOMIZE`) |
| `seccomp.diff` | The difference between the default profile and the lab profile |
| `install.txt` | The nightly toolchain and cargo-fuzz install log inside the container |

How to re-run: steps 46 to 48 of `../run-linux.sh` (see `../README.md`, "The seccomp profile").

Left out: nothing; the folder had only these four files.
