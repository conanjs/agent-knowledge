# Shared by the run-*.sh scripts, which scripts/lab.sh starts from the lab folder.
export NO_COLOR=1 FORCE_COLOR=0
LAB=$(pwd)
SHOP=$LAB/shop
BIN=$SHOP/node_modules/.bin
ESL=eslint.config.mjs; CORE=eslint.core.config.mjs; DC=.dependency-cruiser.cjs
tsc() { "$BIN/tsc" "$@"; }
eslint() { "$BIN/eslint" "$@"; }
depcruise() { "$BIN/depcruise" "$@"; }
vitest() { "$BIN/vitest" "$@"; }
h() { printf '\n## %s\n' "$*"; }
# run <command...>: prints the command, then its output, then its exit code
run() {
  printf '$ %s\n' "$*"
  set +e
  "$@" 2>&1
  code=$?
  set -e
  printf '[exit %s]\n' "$code"
}
version_of() { sed -n 's/.*"version": "\(.*\)".*/\1/p' "$SHOP/node_modules/$1/package.json" | head -1; }
header() {
  printf '# %s\n# %s; node %s; pnpm %s; Git Bash on Windows 11 x64\n' "$1" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$(node -v)" "$(pnpm -v)"
}
tools_header() {
  header "$1. TypeScript $(tsc -v | cut -d' ' -f2), ESLint $(eslint -v), eslint-plugin-boundaries $(version_of eslint-plugin-boundaries), dependency-cruiser $(depcruise --version)"
  echo "# rule files: $ESL (ESLint with eslint-plugin-boundaries), $CORE (ESLint core, no-restricted-imports), $DC (dependency-cruiser); one run per probe"
}
# four: one line per tool, its exit code and its first error. Exit 0 means the tool accepted the tree.
four() {
  local out
  set +e
  printf 'tsc (type-check)          : '; out=$(tsc -p tsconfig.json 2>&1); echo "exit $? $(echo "$out" | head -1)"
  printf 'eslint boundaries plugin  : '; out=$(eslint -c "$ESL" src test 2>&1); echo "exit $? $(echo "$out" | grep -E ' error ' | head -1 | sed -E 's/ +/ /g')"
  printf 'eslint no-restricted-imp. : '; out=$(eslint -c "$CORE" src test 2>&1); echo "exit $? $(echo "$out" | grep -E ' error ' | head -1 | sed -E 's/ +/ /g')"
  printf 'dependency-cruiser        : '; out=$(depcruise src test --config "$DC" 2>&1); echo "exit $? $(echo "$out" | grep -E '^ +error |no dependency violations' | head -1 | sed -E 's/ +/ /g')"
  set -e
}
ADDED=()
# add <path> <line>...: writes a file of the given lines, prints it, and remembers it for cleanup
add() {
  local path=$1; shift
  mkdir -p "$(dirname "$path")"; printf '%s\n' "$@" > "$path"; ADDED+=("$path")
  printf '+ %s\n' "$path"; printf '    %s\n' "$@"
}
cleanup() { for f in "${ADDED[@]}"; do rm -f "${f:?}"; done; ADDED=(); rmdir src/areas/orders/rules 2>/dev/null || true; }
# probe <title> <path> <line>...: one added file, the four tools, the file removed again
probe() { printf '\n### %s\n' "$1"; shift; add "$@"; four; cleanup; }
