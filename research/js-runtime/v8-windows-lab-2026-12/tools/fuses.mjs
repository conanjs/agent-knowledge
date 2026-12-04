// fuses.mjs: reads Electron's fuse wire from an executable without starting it. The wire follows the sentinel
// "dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX": one version byte, one length byte, then one byte per fuse ('1' on, '0' off,
// 'r' removed). Fuse 0 is RunAsNode (ELECTRON_RUN_AS_NODE honoured). Source: @electron/fuses (FuseV1Options order:
// RunAsNode, EnableCookieEncryption, EnableNodeOptionsEnvironmentVariable, EnableNodeCliInspectArguments,
// EnableEmbeddedAsarIntegrityValidation, OnlyLoadAppFromAsar, LoadBrowserProcessSpecificV8Snapshot,
// GrantFileProtocolExtraPrivileges). Usage: node fuses.mjs <exe> [<exe> ...]
import fs from 'node:fs';
const SENTINEL = Buffer.from('dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX');
const NAMES = ['RunAsNode', 'CookieEncryption', 'NodeOptionsEnv', 'NodeCliInspect', 'AsarIntegrity', 'OnlyLoadAppFromAsar', 'BrowserV8Snapshot', 'FileProtocolPrivileges'];
for (const exe of process.argv.slice(2)) {
  let buf; try { buf = fs.readFileSync(exe); } catch (e) { console.log(`${exe}: ${e.code}`); continue; }
  const i = buf.indexOf(SENTINEL);
  if (i < 0) { console.log(`${exe}: no fuse wire (not Electron, or a launcher stub)`); continue; }
  const ver = buf[i + SENTINEL.length], len = buf[i + SENTINEL.length + 1];
  const fuses = [...buf.subarray(i + SENTINEL.length + 2, i + SENTINEL.length + 2 + len)].map((b, k) => `${NAMES[k] ?? k}=${String.fromCharCode(b)}`);
  const m = buf.toString('latin1').match(/Electron\/(\d+\.\d+\.\d+)/);
  console.log(`${exe}: wire v${ver}, ${fuses.join(' ')}${m ? ` | contains "Electron/${m[1]}"` : ''}`);
}
