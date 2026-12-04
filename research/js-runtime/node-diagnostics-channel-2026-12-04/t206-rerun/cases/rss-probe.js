// T-206 part 5: grows the heap like ../../cases/oom.js, and logs memory as seen by the process and by its cgroup.
// Each log line ("probe") holds:
//   stat_rss_bytes   /proc/self/stat field 24 (pages) x page size: the value libuv's uv_resident_set_memory returns
//   status           VmRSS, RssAnon, RssFile, RssShmem from /proc/self/status (kB in the file; printed in bytes)
//   mu_rss           process.memoryUsage().rss
//   cg               /sys/fs/cgroup memory.current, memory.peak, memory.max, and anon, file, kernel, shmem from memory.stat
//   files            the resident size of each file-backed mapping in /proc/self/smaps, summed per path (bytes)
// The first line also holds process.report.getReport().resourceUsage.rss and maxRss, read right after /proc/self/stat,
// to compare their unit with /proc.
'use strict';
const fs = require('node:fs');

const PAGE = Number(require('node:child_process').execFileSync('getconf', ['PAGESIZE']).toString().trim());

function statRss() {
  const t = fs.readFileSync('/proc/self/stat', 'utf8');
  const rest = t.slice(t.lastIndexOf(')') + 2).split(' '); // rest[0] is field 3 (state)
  return Number(rest[24 - 3]) * PAGE;
}
function status() {
  const out = {};
  for (const line of fs.readFileSync('/proc/self/status', 'utf8').split('\n')) {
    const m = line.match(/^(VmRSS|RssAnon|RssFile|RssShmem):\s+(\d+) kB/);
    if (m) out[m[1]] = Number(m[2]) * 1024;
  }
  return out;
}
function readCg(name) {
  try { return fs.readFileSync('/sys/fs/cgroup/' + name, 'utf8').trim(); } catch (e) { return 'n/a (' + e.code + ')'; }
}
function cg() {
  const stat = {};
  for (const line of readCg('memory.stat').split('\n')) {
    const [k, v] = line.split(' ');
    if (['anon', 'file', 'kernel', 'shmem', 'file_mapped'].includes(k)) stat[k] = Number(v);
  }
  return { current: readCg('memory.current'), peak: readCg('memory.peak'), max: readCg('memory.max'), ...stat };
}
function files() {
  const per = {};
  let path = null;
  for (const line of fs.readFileSync('/proc/self/smaps', 'utf8').split('\n')) {
    const head = line.match(/^[0-9a-f]+-[0-9a-f]+ \S+ \S+ \S+ \d+\s*(.*)$/);
    if (head) { path = head[1].startsWith('/') ? head[1] : null; continue; }
    const m = line.match(/^Rss:\s+(\d+) kB/);
    if (m && path) per[path] = (per[path] || 0) + Number(m[1]) * 1024;
  }
  return Object.fromEntries(Object.entries(per).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]));
}
function probe(label, extra) {
  const line = { label, stat_rss_bytes: statRss(), ...extra, status: status(), mu_rss: process.memoryUsage().rss, cg: cg(), files: files() };
  console.log('probe ' + JSON.stringify(line));
}

// Unit check: getReport()'s rss next to /proc/self/stat read at the same moment.
{
  const before = statRss();
  const r = process.report.getReport().resourceUsage;
  const after = statRss();
  probe('start', { page_size: PAGE, report_rss: r.rss, report_maxRss: r.maxRss, stat_rss_before_report: before, stat_rss_after_report: after });
}

const keep = [];
setInterval(() => {}, 1000);
let next = 8 * 1024 * 1024;
for (;;) {
  keep.push(new Array(100000).fill({ a: keep.length }));
  const used = process.memoryUsage().heapUsed;
  if (used >= next) { probe('heapUsed>=' + (next >> 20) + 'MiB'); next += 8 * 1024 * 1024; }
}
