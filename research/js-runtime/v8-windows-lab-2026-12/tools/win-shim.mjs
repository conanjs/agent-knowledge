// win-shim.mjs: preloaded with --import in the "norm" runs of run-matrix.ps1. Many lab scripts re-run themselves in a
// child process and parse what V8 prints there. On Windows that text differs in two ways that break their parsers,
// not V8's behaviour (checked 2026-12-02 on Node.js 22.23.4, 24.22.1 and 25.7.0, Windows 11 x64):
//   1. lines end in "\r\n" (the C runtime's text mode), so a regex with "\)\n" or a split('\n') keeps a "\r";
//   2. addresses print as 16 upper-case hex digits without "0x" (for example 0000022BA04D4F71, MSVC's %p), so a
//      regex such as /^Inlining 0x/ or / \(sfi = 0x[0-9a-f]+\)/ never matches.
// This shim rewrites the stdout and stderr strings that spawnSync, execFileSync and execSync return in the parent:
// "\r\n" -> "\n", and a 16-digit upper-case hex word -> "0x" + the same number in lower case without leading zeros
// (the Linux form). The child processes and V8 itself are not changed.
import cp from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
// An address is matched only as 16 digits that start with "0000" (x64 Windows user-space addresses are below
// 0x0000800000000000) and follow no word character or dot, so the digits of a number such as 6.0508699999999997 are
// left alone (the first version of this shim broke code-cache.mjs's JSON that way on 2026-12-02).
const fix = (s) => (typeof s === 'string' ? s.replace(/\r\n/g, '\n').replace(/(?<![\w.])0000[0-9A-F]{12}\b/g, (h) => '0x' + (h.replace(/^0+/, '').toLowerCase() || '0')) : s);
const { spawnSync, execFileSync, execSync } = cp;
cp.spawnSync = function (...a) { const r = spawnSync.apply(this, a); if (r) { r.stdout = fix(r.stdout); r.stderr = fix(r.stderr); if (Array.isArray(r.output)) r.output = r.output.map(fix); } return r; };
cp.execFileSync = function (...a) { return fix(execFileSync.apply(this, a)); };
cp.execSync = function (...a) { return fix(execSync.apply(this, a)); };
syncBuiltinESMExports();
