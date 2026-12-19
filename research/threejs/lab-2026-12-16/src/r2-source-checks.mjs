// R2 lab candidates that need no GPU: does r187 still have useLegacyLights, and does the
// Lambert shader light per fragment? Reads the shipped build and the ShaderLib program text.
import * as THREE from 'three';
import fs from 'node:fs';
import { createRequire } from 'node:module';
console.log(`three r${THREE.REVISION}, node ${process.version}`);
const req = createRequire(import.meta.url);
const buildDir = req.resolve('three').replace(/three\.cjs$/, '');
for (const f of ['three.core.js', 'three.module.js']) {
  const text = fs.readFileSync(buildDir + f, 'utf8');
  console.log(`useLegacyLights occurrences in build/${f}:`, (text.match(/useLegacyLights/g) ?? []).length);
}
const lam = THREE.ShaderLib.lambert;
console.log('lambert vertex shader includes lights_fragment_begin:', lam.vertexShader.includes('lights_fragment_begin'));
console.log('lambert fragment shader includes lights_fragment_begin:', lam.fragmentShader.includes('lights_fragment_begin'));
console.log('lambert fragment shader includes lights_lambert_pars_fragment:', lam.fragmentShader.includes('lights_lambert_pars_fragment'));
console.log('MeshLambertMaterial().type =', new THREE.MeshLambertMaterial().type);
console.log('PCFSoftShadowMap constant =', THREE.PCFSoftShadowMap, '; PCFShadowMap =', THREE.PCFShadowMap);
const ba = new THREE.BufferAttribute(new Float32Array(9), 3);
console.log('BufferAttribute version before/after needsUpdate:', ba.version, (ba.needsUpdate = true, ba.version));
