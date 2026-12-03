# T-169 attempt 1 (2026-12-03 15:18–15:38): shaping did NOT take effect

`tools/t108-shape.sh` loaded two dummynet rules into the pf sub-anchor `com.apple/t108` (pf was already enabled with
Apple's anchors only, so the main ruleset was left alone) and set the dnctl pipes per condition (`shape.log`). The RTT
check before each condition (`shp-rtt-checks.txt`) shows no delay: connect + 1-byte reply 0.2–3.4 ms under "10 0" and
"25 0.01", the same as loopback, and Chrome downloaded at 1–2.6 GB/s in every condition. So the 27 runs here are plain
loopback runs and are NOT evidence about a delayed or lossy link. Likely cause (not verified): the main ruleset that was
active had been loaded by the system without the `dummynet-anchor "com.apple/*"` line of /etc/pf.conf, so the sub-anchor
was never evaluated. Making it work would mean reloading the main ruleset, which can flush rules the system added at
startup (pfctl warns about this), so it was not tried. Teardown was clean: anchor empty, pipes deleted, pf state as before.
