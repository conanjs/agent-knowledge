# T-203 re-run of the localization lab, 2026-12-04

**What and why.** T-203 (background: `research/_audit/t202-markers-2026-12-04/README.md`, "R list"). Four claims that
the docs mark "(analysis, ours) ⚠️ unverified" rest on this lab (`../`, T-94); a short run settles or corrects each.

| # | Doc and line (main at 7d42aa0) | Claim |
|---|---|---|
| 1 | `knowledge/dotnet/app-model/localization-and-resources.md:75` | A neutral culture has no region, so no currency |
| 2 | `knowledge/dotnet/app-model/localization-deep-dive.md:116` | A culture set at the start of a request or job reaches the work it starts; pool threads already running other work were not tested |
| 3 | `knowledge/dotnet/app-model/localization-deep-dive.md:145` | An invariant-globalization image cannot serve translations unless the setting is off; this is common for small images |
| 4 | `knowledge/dotnet/app-model/localization-deep-dive.md:156` | Listing `fr-FR` or `fr-CA` as a supported culture gives real currency formats |

**Run-time estimate** (written before the run): smoke about 1 minute (build plus one mode), main about 1 minute, image
check about 1 minute plus one small pull.
