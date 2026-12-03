// get-electron.mjs: downloads the official Electron zip for win32-x64 with the electron package's own downloader
// (@electron/get), which checks it against the release's SHASUMS256.txt, and prints the zip's path and SHA-256.
// Needed because electron's install.js unpacks with @electron-internal/extract-zip, whose native binding is unsigned
// and blocked by Smart App Control on this machine. Usage: node get-electron.mjs <electron prefix dir> <version>
import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const [prefix, version] = process.argv.slice(2);
const require = createRequire(path.join(path.resolve(prefix), 'node_modules', 'electron', 'package.json'));
const get = await import(pathToFileURL(require.resolve('@electron/get')).href);
const zip = await get.downloadArtifact({ version, artifactName: 'electron', platform: 'win32', arch: 'x64' });
const sha = crypto.createHash('sha256').update(fs.readFileSync(zip)).digest('hex');
console.log(JSON.stringify({ zip, sha256: sha, bytes: fs.statSync(zip).size }));
