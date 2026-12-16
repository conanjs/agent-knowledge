// R3 lab candidates that need no GPU: what setHex(0x808080) stores, whether ImageLoader and
// TextureLoader go through THREE.Cache, and what GLTFLoader requires for Meshopt in r187.
import * as THREE from 'three';
import fs from 'node:fs';
import { createRequire } from 'node:module';
console.log(`three r${THREE.REVISION}, node ${process.version}`);
console.log('ColorManagement.enabled =', THREE.ColorManagement.enabled, '; workingColorSpace =', THREE.ColorManagement.workingColorSpace);
console.log('new Color().setHex(0x808080).r =', new THREE.Color().setHex(0x808080).r.toFixed(7));
console.log('new Color().setHex(0x808080, LinearSRGBColorSpace).r =', new THREE.Color().setHex(0x808080, THREE.LinearSRGBColorSpace).r.toFixed(7));
console.log('Color(0x808080).getHexString() round trip =', new THREE.Color(0x808080).getHexString());
console.log('Cache.enabled default =', THREE.Cache.enabled);
const req = createRequire(import.meta.url);
const root = req.resolve('three').replace(/build[\\/]three\.cjs$/, '');
const read = (p) => fs.readFileSync(root + p, 'utf8');
for (const f of ['src/loaders/ImageLoader.js', 'src/loaders/TextureLoader.js', 'src/loaders/FileLoader.js', 'src/loaders/ImageBitmapLoader.js']) {
  const t = read(f);
  console.log(`${f}: imports Cache = ${/import \{[^}]*\bCache\b[^}]*\} from/.test(t)}, Cache.get calls = ${(t.match(/Cache\.get\(/g) ?? []).length}, Cache.add calls = ${(t.match(/Cache\.add\(/g) ?? []).length}`);
}
const g = read('examples/jsm/loaders/GLTFLoader.js');
const meshoptLines = g.split('\n').map((l, i) => [i + 1, l.trim()]).filter(([, l]) => /setMeshoptDecoder requires|MeshoptDecoder.*must|meshoptDecoder\b.*throw|throw new Error\( 'THREE.GLTFLoader: setMeshoptDecoder/.test(l));
console.log('GLTFLoader meshopt error lines:', JSON.stringify(meshoptLines));
console.log('GLTFLoader extension names mentioning meshopt:', JSON.stringify([...new Set(g.match(/[A-Z]+_meshopt_compression/g))]));
const cs = g.split('\n').map((l, i) => [i + 1, l.trim()]).filter(([, l]) => /colorSpace = SRGBColorSpace|flipY = false/.test(l));
console.log('GLTFLoader colorSpace/flipY lines:', JSON.stringify(cs));
const lines = g.split('\n').map((l, i) => [i + 1, l.trim()]);
console.log('GLTFLoader optional-Meshopt fallback comment:', JSON.stringify(lines.filter(([, l]) => /fallback buffer data is present/.test(l))));
console.log('GLTFLoader texture cache key:', JSON.stringify(lines.filter(([, l]) => /const cacheKey = \( sourceDef\.uri/.test(l))));
console.log('GLTFLoader slots assigned SRGBColorSpace:', JSON.stringify([...new Set(lines.filter(([, l]) => /assignTexture\(.*SRGBColorSpace \)/.test(l)).map(([, l]) => l.match(/'(\w+)'/)[1]))]));
