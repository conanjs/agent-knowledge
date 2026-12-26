import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';

const [allowedDir, deniedDir] = process.argv.slice(2);
console.log(`node=${process.version} platform=${process.platform}`);

const allowedFile = path.join(allowedDir, 'ok.txt');
const deniedFile = path.join(deniedDir, 'secret.txt');

// Verify Buffer-typed paths enforce --allow-fs-read / --allow-fs-write on callback and promises APIs.
const deniedBuf = Buffer.from(deniedFile);
const allowedBuf = Buffer.from(allowedFile);

const results = {};

results.readAllowed = await fsp.readFile(allowedBuf, 'utf8');

try {
  await fsp.readFile(deniedBuf, 'utf8');
  results.readDeniedPromise = 'UNEXPECTED_SUCCESS';
} catch (err) {
  results.readDeniedPromise = `${err.code}:${err.permission}`;
}

results.readDeniedCb = await new Promise((resolve) => {
  fs.readFile(deniedBuf, 'utf8', (err) => {
    resolve(err ? `${err.code}:${err.permission}` : 'UNEXPECTED_SUCCESS');
  });
});

try {
  await fsp.writeFile(deniedBuf, 'blocked');
  results.writeDeniedPromise = 'UNEXPECTED_SUCCESS';
} catch (err) {
  results.writeDeniedPromise = `${err.code}:${err.permission}`;
}

results.writeDeniedCb = await new Promise((resolve) => {
  fs.writeFile(deniedBuf, 'blocked', (err) => {
    resolve(err ? `${err.code}:${err.permission}` : 'UNEXPECTED_SUCCESS');
  });
});

console.log(JSON.stringify(results));
