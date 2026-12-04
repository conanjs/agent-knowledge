# T-200 re-run, lab L9 case G4: which `go vet -vettool` units re-run, and why (Go 1.27.4, x/tools v0.53.0, 2026-12-04)

## Run-time estimate (written before the main run)

About 2 minutes: one offline `go install` of the analyzer and four `go vet -x` runs on the two-package sample module, the first with an empty build cache. Durations are not findings here.
