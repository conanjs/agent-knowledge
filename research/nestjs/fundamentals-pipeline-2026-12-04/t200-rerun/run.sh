#!/usr/bin/env bash
# T-200 lab L7 re-run, cases E2 (ClassSerializerInterceptor, nested values) and E3 (request-scoped provider through DiscoveryService): host wrapper, one stage per call.
# Usage (Git Bash on Windows, from any folder): bash run.sh <stage> [args]
#   prep             copy the original lab's package files, tsconfig and two helper sources here; record hashes and Docker
#   install-offline  npm ci --offline from the e1-npm-cache volume, --network none
#   install-online   npm ci from registry.npmjs.org (only if install-offline failed; V approved this download)
#   verify-install   compare every installed package version with package-lock.json, --network none
#   build [tag]      npx tsc, --network none, output out/build[-tag].txt
#   smoke            the original lab's smoke probe (dist/smoke.js), --network none
#   probe <name> <mode>  node dist/<name>.js <mode>, --network none, output out/<name>-<mode>.txt (E2 and E3 take the mode "run")
#   excerpts         the installed library source lines that explain the results (out/excerpts.txt)
# Every output goes to out/<stage>.txt by redirection; an existing output is never overwritten (the stage stops).
set -uo pipefail
export MSYS_NO_PATHCONV=1
HERE="$(cd "$(dirname "$0")" && pwd)"
W="$(cd "$HERE" && (pwd -W 2>/dev/null || pwd))"
IMG=node:24.22.1-bookworm-slim
P=t200-l7-fun
cd "$HERE"
mkdir -p out
digest() { docker image inspect $IMG --format '{{index .RepoDigests 0}}' | sed 's/.*@//'; }
guard() { if [ -e "out/$1.txt" ]; then echo "out/$1.txt exists; move it to out/superseded/ first" >&2; exit 2; fi; }
# dr <container suffix> <extra docker options...> -- <command for sh -c>
dr() {
  local name=$1; shift
  local opts=(); while [ "$1" != "--" ]; do opts+=("$1"); shift; done; shift
  echo "# image $IMG@$(digest) | $(date -u +%FT%TZ) | docker run --rm --name $P-$name ${opts[*]} -v <this folder>:/rerun -w /rerun $IMG sh -c '$1'"
  timeout 600 docker run --rm --name "$P-$name" "${opts[@]}" -v "$W:/rerun" -w /rerun $IMG sh -c "$1" 2>&1
  echo "exit=$?"
}
stage=${1:?stage}
case $stage in
  prep)
    guard prep
    { echo "# prep | $(date -u +%FT%TZ) | host $(uname -a)"
      echo "## folder (Windows path): $W"
      cp ../package.json ../package-lock.json ../tsconfig.json . && cp ../src/util.ts ../src/smoke.ts src/
      echo "## sha256: original (..) and copy (.)"
      for f in package.json package-lock.json tsconfig.json src/util.ts src/smoke.ts; do sha256sum "../$f" "$f"; done
      echo "## docker"
      docker version --format 'client {{.Client.Version}} | server {{.Server.Version}} {{.Server.Os}}/{{.Server.Arch}}'
      docker image inspect $IMG --format 'image {{.Id}} | {{index .RepoDigests 0}} | {{.Os}}/{{.Architecture}} | {{.Size}} bytes'
      docker volume inspect e1-npm-cache --format 'volume {{.Name}} | driver {{.Driver}} | created {{.CreatedAt}}'
      docker run --rm --name $P-cache-du --network none -v e1-npm-cache:/c:ro $IMG sh -c 'du -sk /c; ls /c' 2>&1
      echo "exit=$?"
    } > out/prep.txt 2>&1 ;;
  install-offline)
    guard install-offline
    dr install-offline --network none -v e1-npm-cache:/root/.npm -- \
      'node -v; npm -v; npm config get cache; npm ci --offline --no-audit --no-fund; echo npm_ci_exit=$?' > out/install-offline.txt 2>&1 ;;
  install-online)
    guard install-online
    dr install-online -v e1-npm-cache:/root/.npm -- \
      'node -v; npm -v; npm config get registry; npm ci --no-audit --no-fund; echo npm_ci_exit=$?' > out/install-online.txt 2>&1 ;;
  verify-install)
    guard verify-install
    dr verify-install --network none -- 'node verify-install.js; npm ls --depth=0' > out/verify-install.txt 2>&1 ;;
  build)
    b=build${2:+-$2}
    guard $b
    dr $b --network none -- 'npx tsc -p tsconfig.json; echo tsc_exit=$?; ls dist' > out/$b.txt 2>&1 ;;
  smoke)
    guard smoke
    dr smoke --network none -- 'node dist/smoke.js' > out/smoke.txt 2>&1 ;;
  probe)
    name=${2:?probe name}; mode=${3:?mode}
    guard "$name-$mode"
    dr "$name-$mode" --network none -- "node dist/$name.js $mode" > "out/$name-$mode.txt" 2>&1 ;;
  excerpts)
    guard excerpts
    dr excerpts --network none -- 'for f in node_modules/@nestjs/common/serializer/class-serializer.interceptor.js:53,78 node_modules/class-transformer/cjs/TransformOperationExecutor.js:118,130 node_modules/@nestjs/core/injector/instance-loader.js:21,38 node_modules/@nestjs/core/injector/injector.js:68,80 node_modules/@nestjs/core/injector/injector.js:925,930 node_modules/@nestjs/core/injector/injector.js:960,971 node_modules/@nestjs/core/injector/instance-wrapper.js:285,291; do p=${f%%:*}; r=${f#*:}; echo "## $p lines $r"; sed -n "${r}p" "$p" | nl -ba -v ${r%%,*}; done' > out/excerpts.txt 2>&1 ;;
  *) echo "unknown stage $stage" >&2; exit 2 ;;
esac
