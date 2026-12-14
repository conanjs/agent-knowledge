#!/bin/sh
# Part B: notes, suppression directives and generated-code markers, offline.
set -u
. /lab/scripts/lib.sh
W=/tmp/work
export GOFLAGS=-mod=mod GOMODCACHE=$W/modcache GOLANGCI_LINT_CACHE=$W/golangci-cache
PATH=/gobin:$PATH
cp -r /lab/supp $W/supp && cd $W/supp || exit 1
go build -C /lab/scripts/notes -o $W/bin/notes . || exit 1
# gl CONFIG PATTERN: run golangci-lint with CONFIG, print the lines matching
# PATTERN plus the summary, and keep golangci-lint's own exit status.
gl() {
	printf '$ golangci-lint run --output.text.print-issued-lines=false -c %s ./...   (lines matching %s)\n' "$1" "$2"
	golangci-lint run --output.text.print-issued-lines=false -c "$1" ./... > $W/gl.txt 2>&1
	s=$?
	grep -E "$2|issues:|^\* |level=" $W/gl.txt
	printf '[exit %s]\n' "$s"
}

section "versions"
go version
staticcheck -version
golangci-lint version | cut -d' ' -f1-4,6-8

section "notes: the sample"
show notes.go
section "notes: what go/doc collects (scripts/notes, go/doc.NewFromFiles)"
run $W/bin/notes $W/supp example.com/supp
section "notes: what go doc prints"
run go doc .
run "go doc -all . | tail -4"
run "go doc -all . | grep -nE 'TODO|FIXME|todo|X[(]|BUG'"
section "notes: godox (golangci-lint, default keywords)"
show golangci.godox.yml
gl golangci.godox.yml 'godox'

section "staticcheck directives: the samples"
show lintignore.go fileignore.go nolintsc.go
section "staticcheck directives: staticcheck (default checks)"
run staticcheck ./...
section "staticcheck directives: the same package through golangci-lint (standard set)"
gl golangci.standard.yml 'ignore.go|nolintsc.go'

section "nolint: the sample"
show nolint.go
section "nolint: standard linters, no nolintlint"
show golangci.standard.yml
gl golangci.standard.yml 'nolint.go'
section "nolint: nolintlint with its default settings"
show golangci.nolintlint-defaults.yml
gl golangci.nolintlint-defaults.yml 'nolint.go'
section "nolint: nolintlint with require-explanation, require-specific, allow-unused: false"
show golangci.nolintlint-strict.yml
gl golangci.nolintlint-strict.yml 'nolint.go'

section "generated files: the two markers"
run head -1 gen.go gen_lax.go
section "generated files: default exclusion (no exclusions.generated key)"
gl golangci.standard.yml 'gen'
section "generated files: generated: lax"
show golangci.generated-lax.yml
gl golangci.generated-lax.yml 'gen'
section "generated files: generated: disable"
gl golangci.generated-disable.yml 'gen'
