# Shared by the run-*.sh scripts, which scripts/lab.sh starts from the lab folder.
export NO_COLOR=1 FORCE_COLOR=0
LAB=$(pwd)
SHOP=$LAB/shop
BIN=$SHOP/node_modules/.bin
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
tree() { (cd "$1" && find . -type f -not -path '*/node_modules/*' -not -path '*/dist/*' -not -path '*/dist-lab/*' -not -path './tmp/*' -not -name '*.tsbuildinfo' | sort | sed 's#^\./#  #'); }
header() {
  printf '# %s\n# %s; node %s; pnpm %s; Git Bash on Windows 11 x64\n' "$1" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$(node -v)" "$(pnpm -v)"
}
