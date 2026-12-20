#!/bin/sh
# macOS only: runs a Node.js script, samples all its threads for 1 second with `sample`, and prints one line per thread:
# the thread's name and the chain of functions it was in (outermost first), with how many of the samples were there.
# Usage: sh sample-threads.sh <script.cjs>
node "$1" > /tmp/sample-threads-pid.txt &
sleep 1.2
PID=$(awk '/^pid/ {print $2}' /tmp/sample-threads-pid.txt)
sample "$PID" 1 -file /tmp/sample-threads-raw.txt > /dev/null 2>&1
kill "$PID" 2>/dev/null; wait 2>/dev/null
python3 -I - <<'PY'
import re
raw = open('/tmp/sample-threads-raw.txt', encoding='utf-8', errors='replace').read()
lines = raw.split('Call graph:')[1].split('Total number in stack')[0].splitlines()
threads = []; cur = None
for l in lines:
    m = re.match(r'^    (\d+) Thread_\w+\s*(.*)$', l)
    if m:
        name = re.sub(r'^DispatchQueue_\d+:\s*', '', m.group(2)).lstrip(': ').strip()
        cur = {'name': name or '(system work queue thread)', 'frames': []}; threads.append(cur); continue
    m = re.match(r'^(    [+ |!:]*?)(\d+) (.+?)\s+\(in ([^)]+)\)', l)
    if m and cur is not None:
        fn = m.group(3).replace('(anonymous namespace)::', '')
        cur['frames'].append((len(m.group(1)), int(m.group(2)), re.sub(r'\(.*$', '', fn).strip(), m.group(4)))
def heaviest_chain(frames):
    chain = []; i = 0
    while i < len(frames):
        depth = frames[i][0]
        # siblings at this depth until the subtree of the parent ends
        j = i; best = i
        while j < len(frames) and frames[j][0] >= depth:
            if frames[j][0] == depth and frames[j][1] > frames[best][1]: best = j
            j += 1
        chain.append(frames[best])
        # children of best: the frames right after it that are deeper
        k = best + 1
        if k >= len(frames) or frames[k][0] <= depth: break
        end = k
        while end < len(frames) and frames[end][0] > depth: end += 1
        frames = frames[k:end]; i = 0
    return chain
for t in threads:
    chain = heaviest_chain(t['frames'])
    names = []
    for depth, n, fn, lib in chain:
        if re.match(r'^(thread_start|_pthread_start|start_wqthread|_pthread_wqthread)$', fn): continue
        if lib == '???' or fn.startswith('???') or fn.startswith('Builtins_'):
            if not names or names[-1] != '[JavaScript code]': names.append('[JavaScript code]')
            continue
        if fn.startswith('v8::') and names and names[-1] in ('[V8]', '[JavaScript code]'): continue
        names.append('[V8]' if fn.startswith('v8::') else fn)
    name = 'main thread' if 'main-thread' in t['name'] else t['name']
    if len(names) > 12: names = names[:8] + ['…'] + names[-3:]
    print(f"{name:<28} {' > '.join(names)}")
PY
