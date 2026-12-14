# Shared helpers, sourced by the part scripts.
# run CMD: print the command, run it with stderr merged, print its exit status.
run() {
	printf '$ %s\n' "$*"
	sh -c "$*" 2>&1
	printf '[exit %s]\n' "$?"
}
# section TITLE: a visible separator in the captured output.
section() { printf '\n==== %s\n' "$*"; }
# show FILE...: print files with a header, so the output shows what ran.
show() { for f in "$@"; do printf -- '--- %s\n' "$f"; cat "$f"; done; }
# commit DIR: make DIR a git repository with one commit (gorelease looks for the repository root).
commit() {
	git -C "$1" init -q
	git -C "$1" add -A
	git -C "$1" -c user.name=lab -c user.email=lab@example.invalid commit -q -m "lab state"
}
