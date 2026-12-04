#!/bin/bash
# T-200 L10 re-run (K2, K3; the cluster for K1 too). Runs on the Windows host in Git Bash against the
# t200-l10-k3s container (rancher/k3s:v1.36.7-k3s1, kubelet --pod-max-pids=128) through cache/kubeconfig.
# Run prep-images.sh first: it leaves the image tar files in cache/images/.
# Usage: bash run.sh up | smoke | state <file> | k2 <n> | k3 | down
set -u
cd "$(dirname "$0")"
export MSYS_NO_PATHCONV=1
KC="$(pwd -W)/cache/kubeconfig"; export KUBECONFIG="$KC"
K=kubectl; M=manifests; NODE=t200-l10-k3s; mkdir -p out
case_() { # case_ <file> <description> <command...>: one file per case, command echoed, stdout+stderr kept
  local f=out/$1; shift; local d=$1; shift
  { echo "# $d"; echo "\$ $*"; } > "$f"
  "$@" >> "$f" 2>&1; echo "exit=$?" >> "$f"
}
add() { local f=out/$1; shift; echo "\$ $*" >> "$f"; "$@" >> "$f" 2>&1; echo "exit=$?" >> "$f"; }
waitpod() { $K wait --for=condition=Ready --timeout=90s "$@" > /dev/null; }
node() { docker exec $NODE sh -c "$1"; }
el() { awk -v a="$1" -v b="$2" 'BEGIN{printf "%.1f", b-a}'; }

case "${1:-}" in
up) # same server flags as the original d1-k3s; the image tar files are mounted as the air-gap image folder
  docker run -d --name $NODE --privileged --tmpfs /run --tmpfs /var/run \
    -p 127.0.0.1:26443:6443 -v "$(pwd -W)/cache/images:/var/lib/rancher/k3s/agent/images" \
    rancher/k3s:v1.36.7-k3s1 server \
    --disable traefik --disable metrics-server --disable servicelb --disable local-storage \
    --tls-san 127.0.0.1 --kubelet-arg=pod-max-pids=128
  for i in $(seq 1 60); do docker cp $NODE:/etc/rancher/k3s/k3s.yaml cache/kubeconfig 2>/dev/null && break; sleep 2; done
  sed -i 's#https://127.0.0.1:6443#https://127.0.0.1:26443#' cache/kubeconfig
  for i in $(seq 1 60); do $K get nodes 2>/dev/null | grep -q ' Ready ' && break; sleep 2; done
  $K get nodes ;;

smoke)
  case_ 00-smoke.txt "smoke: versions, kubelet settings, imported images, one pod" sh -c "$K version; $K get nodes -o wide"
  add 00-smoke.txt docker inspect $NODE --format 'container image={{.Image}} config.image={{.Config.Image}} started={{.State.StartedAt}}'
  add 00-smoke.txt sh -c "$K get --raw /api/v1/nodes/\$($K get nodes -o jsonpath='{.items[0].metadata.name}')/proxy/configz | tr ',' '\n' | grep -E 'podPidsLimit|syncFrequency|configMapAndSecretChangeDetectionStrategy|cgroupDriver'"
  add 00-smoke.txt node "crictl images"
  add 00-smoke.txt node "grep -iE 'import|airgap|images' /var/lib/rancher/k3s/agent/containerd/containerd.log | grep -iE 'import' | head -5; echo; ls -l /var/lib/rancher/k3s/agent/images"
  add 00-smoke.txt $K apply -f $M/00-namespaces.yaml
  add 00-smoke.txt $K apply -f $M/40-pid-pidtest.yaml
  waitpod -n pid pod/pidtest
  add 00-smoke.txt $K exec -n pid pidtest -- sh -c 'echo shell ok; cat /sys/fs/cgroup/pids.max'
  add 00-smoke.txt $K get pods -A -o wide
  add 00-smoke.txt sh -c "$K get events -A -o custom-columns=NS:.metadata.namespace,OBJ:.involvedObject.name,REASON:.reason,MSG:.message | grep -iE 'pull|REASON'"
  add 00-smoke.txt $K delete pod pidtest -n pid --wait=true ;;

state) # machine state: every container on the Docker engine, their CPU and memory, the node's load, the host CPU load
  f=$2
  { echo "# machine state at $(date -u +%Y-%m-%dT%H:%M:%SZ)"; } > out/$f
  add $f docker ps -a --format '{{.Names}}\t{{.Image}}\t{{.Status}}'
  add $f docker stats --no-stream --format '{{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.PIDs}}'
  add $f docker info --format 'NCPU={{.NCPU}} MemTotal={{.MemTotal}} Kernel={{.KernelVersion}} ServerVersion={{.ServerVersion}}'
  add $f node "cat /proc/loadavg; nproc"
  add $f powershell.exe -NoProfile -Command "(Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average; (Get-CimInstance Win32_OperatingSystem | ForEach-Object { 'FreeMemKB=' + \$_.FreePhysicalMemory + ' TotalKB=' + \$_.TotalVisibleMemorySize })" ;;

k2) # case 11 of the original lab (ConfigMap patch, then poll the mounted file), run number $2
  i=$2; f=20-k2-run$i.txt
  $K delete pod cm-reader -n cfg --ignore-not-found --wait=true > /dev/null; $K delete configmap app-config -n cfg --ignore-not-found > /dev/null
  $K apply -f $M/10-configmap.yaml -f $M/12-configmap-pod.yaml > /dev/null; waitpod -n cfg pod/cm-reader
  case_ $f "K2 run $i: fresh ConfigMap greeting=hello and fresh pod cm-reader; then patch greeting=bonjour and poll the mounted file every 1 s for up to 180 s" \
    $K exec -n cfg cm-reader -- sh -c 'echo "env GREETING=$GREETING"; echo "file /config/greeting=$(cat /config/greeting)"; ls -la /config/'
  add $f $K get pod cm-reader -n cfg -o jsonpath='pod startTime={.status.startTime} container startedAt={.status.containerStatuses[0].state.running.startedAt}{"\n"}'
  add $f sh -c "echo host_epoch=\$(date +%s.%N) node_epoch=\$(docker exec $NODE date +%s.%N) host_epoch=\$(date +%s.%N)"
  echo "patch sent at $(date -u +%Y-%m-%dT%H:%M:%S.%NZ) (host clock)" >> out/$f
  add $f $K patch configmap app-config -n cfg --type merge -p '{"data":{"greeting":"bonjour"}}'
  start=$(date +%s.%N); echo "patch returned at $(date -u -d @$start +%Y-%m-%dT%H:%M:%S.%NZ) (host clock); t+ below counts from here" >> out/$f
  add $f $K get configmap app-config -n cfg -o jsonpath='resourceVersion={.metadata.resourceVersion} managedFields times={.metadata.managedFields[*].time}{"\n"}'
  for n in $(seq 1 180); do
    v=$($K exec -n cfg cm-reader -- cat /config/greeting 2>&1); now=$(date +%s.%N)
    echo "t+$(el $start $now)s file=$v" >> out/$f
    [ "$v" = bonjour ] && break; sleep 1
  done
  add $f $K exec -n cfg cm-reader -- sh -c 'echo "env GREETING=$GREETING"; echo "file /config/greeting=$(cat /config/greeting)"; echo "subPath /sub/greeting=$(cat /sub/greeting)"; ls -la /config/' ;;

k3) # case 42 of the original lab, first with its plain `sleep` PID 1 (control), then with a PID 1 that reaps
  zcase() { # zcase <file> <pod> <manifest> <description>
    f=$1; p=$2
    $K apply -f $M/$3 > /dev/null; waitpod -n pid pod/$p
    U=$($K get pod $p -n pid -o jsonpath='{.metadata.uid}')
    case_ $f "$4" $K exec -n pid $p -- sh -c 'sh -c "n=0; while [ \$n -lt 1000 ]; do sleep 30 & n=\$((n+1)); echo \$n > /dev/shm/n; done" 2>/dev/null; read n < /dev/shm/n; echo "background sleeps started=$n"'
    add $f sleep 35
    add $f node "d=\$(find /sys/fs/cgroup/kubepods -maxdepth 2 -name pod$U); echo pod cgroup=\$d; echo pids.max=\$(cat \$d/pids.max) pids.current=\$(cat \$d/pids.current); cat \$d/pids.events; echo cgroup.procs:; for q in \$(cat \$d/*/cgroup.procs); do echo \"  \$q \$(cat /proc/\$q/comm) \$(grep NSpid /proc/\$q/status | tr '\t' ' ')\"; done; P1=\$(for q in \$(cat \$d/*/cgroup.procs); do [ \"\$(cat /proc/\$q/comm)\" != pause ] && grep -q 'NSpid:.*[[:space:]]1\$' /proc/\$q/status && echo \$q; done); echo \"container PID 1: host pid \$P1, comm \$(cat /proc/\$P1/comm), cmdline \$(tr '\\0' ' '< /proc/\$P1/cmdline)\"; echo \"children of the container's PID 1, by state:\"; for s in /proc/[0-9]*/status; do awk -v p=\$P1 '/^State/{st=\$2} /^PPid/{if (\$2==p) print st}' \$s 2>/dev/null; done | sort | uniq -c"
    add $f $K exec -n pid $p -- echo exec-into-the-pod
    add $f $K get pod $p -n pid -o jsonpath='restartCount={.status.containerStatuses[0].restartCount}{"\n"}'
    add $f $K delete pod $p -n pid --wait=true
  }
  zcase 30-k3-control-sleep-pid1.txt pidtest 40-pid-pidtest.yaml "K3 control: the original case 42 (PID 1 is a plain sleep): loop of sleep 30 & until fork fails, then 35 s later who holds the PIDs"
  zcase 31-k3-reaper-pid1.txt reaper 43-pid-reaper.yaml "K3: the same loop in a pod whose PID 1 is a busybox sh that waits (while true; do sleep 3600 & wait; done), then 35 s later who holds the PIDs" ;;

down)
  docker rm -f $NODE ;;
esac
echo done
