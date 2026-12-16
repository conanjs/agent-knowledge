// Headless Babylon.js lab: one run per open behaviour claim (NullEngine, no GPU).
import * as B from '@babylonjs/core';
const out = (k, v) => console.log(`${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
out('version', B.Engine.Version);
out('node', process.version);

// 1. WebGPUEngine prototype chain
{
  const chain = []; let p = B.WebGPUEngine.prototype;
  while (p && p.constructor && p.constructor.name !== 'Object') { chain.push(p.constructor.name); p = Object.getPrototypeOf(p); }
  out('webgpuEngine.prototypeChain', chain.join(' > '));
}

function fresh() {
  const engine = new B.NullEngine();
  const scene = new B.Scene(engine);
  const camera = new B.FreeCamera('cam', new B.Vector3(0, 0, -10), scene);
  camera.setTarget(B.Vector3.Zero());
  new B.HemisphericLight('h', new B.Vector3(0, 1, 0), scene);
  return { engine, scene, camera };
}

// 2. getFps before any frame
{
  const { engine } = fresh();
  out('getFps.beforeFirstFrame', engine.getFps());
  engine.dispose();
}

// 3. Observable order in one scene.render()
{
  const { engine, scene } = fresh();
  B.MeshBuilder.CreateBox('b', {}, scene);
  const log = [];
  const sceneObs = ['onBeforeAnimationsObservable', 'onAfterAnimationsObservable', 'onBeforeRenderObservable', 'onBeforeActiveMeshesEvaluationObservable', 'onAfterActiveMeshesEvaluationObservable', 'onBeforeRenderTargetsRenderObservable', 'onAfterRenderTargetsRenderObservable', 'onBeforeCameraRenderObservable', 'onBeforeDrawPhaseObservable', 'onAfterDrawPhaseObservable', 'onAfterCameraRenderObservable', 'onAfterRenderObservable', 'onBeforePhysicsObservable', 'onAfterPhysicsObservable'];
  for (const n of sceneObs) if (scene[n]) scene[n].add(() => log.push(n)); else log.push(`(missing ${n})`);
  engine.onBeginFrameObservable.add(() => log.push('engine.onBeginFrameObservable'));
  engine.onEndFrameObservable.add(() => log.push('engine.onEndFrameObservable'));
  engine.runRenderLoop(() => scene.render());
  await new Promise((r) => setTimeout(r, 100));
  engine.stopRenderLoop();
  // keep only the first frame (up to the first onEndFrame)
  const end = log.indexOf('engine.onEndFrameObservable');
  out('frameOrder.firstFrame', log.slice(0, end + 1));
  out('getFps.afterFrames', Math.round(engine.getFps()));
  engine.dispose();
}

// 4. Removing an observer while the observable notifies
{
  const o = new B.Observable(); const log = [];
  let second;
  o.add(() => { log.push('first'); o.remove(second); });
  second = o.add(() => log.push('second'));
  o.add(() => log.push('third'));
  o.notifyObservers(1); log.push('|'); o.notifyObservers(2);
  out('observable.removeOtherDuringNotify', log.join(','));
  const o2 = new B.Observable(); const log2 = [];
  o2.addOnce(() => log2.push('once'));
  o2.add(() => log2.push('always'));
  o2.notifyObservers(1); o2.notifyObservers(2);
  out('observable.addOnce', log2.join(','));
  const o3 = new B.Observable(); const log3 = [];
  o3.add(() => log3.push('m1'), 1); o3.add(() => log3.push('m2'), 2);
  o3.notifyObservers(0, 2);
  out('observable.mask2notifies', log3.join(','));
}

// 5. whenReadyAsync timing
{
  const { engine, scene } = fresh();
  B.MeshBuilder.CreateBox('b', {}, scene);
  let frames = 0; scene.onAfterRenderObservable.add(() => frames++);
  engine.runRenderLoop(() => scene.render());
  const t0 = performance.now();
  await scene.whenReadyAsync();
  out('whenReadyAsync.resolvedAfter', { ms: Math.round(performance.now() - t0), framesRendered: frames });
  engine.stopRenderLoop(); engine.dispose();
}

// 6. Render after scene.dispose
{
  const { engine, scene } = fresh();
  scene.render();
  scene.dispose();
  try { scene.render(); out('render.afterSceneDispose', 'no throw'); } catch (e) { out('render.afterSceneDispose', `throws ${e.constructor.name}: ${e.message}`); }
  out('engine.scenes.afterSceneDispose', engine.scenes.length);
  engine.dispose();
}

// 7. freezeActiveMeshes and a mesh added later
{
  const { engine, scene } = fresh();
  const a = B.MeshBuilder.CreateBox('a', {}, scene);
  scene.render();
  scene.freezeActiveMeshes();
  scene.render();
  const b = B.MeshBuilder.CreateBox('b', {}, scene);
  scene.render();
  const names = () => scene.getActiveMeshes().data.slice(0, scene.getActiveMeshes().length).map((m) => m.name);
  out('freeze.activeAfterAddingB', names());
  b.alwaysSelectAsActiveMesh = true; scene.render();
  out('freeze.activeAfterAlwaysSelect', names());
  scene.unfreezeActiveMeshes(); scene.render();
  out('freeze.activeAfterUnfreeze', names());
  engine.dispose();
}

// 8. What mesh.dispose() frees by default
{
  const { engine, scene } = fresh();
  const parent = B.MeshBuilder.CreateBox('parent', {}, scene);
  const child = B.MeshBuilder.CreateBox('child', {}, scene); child.parent = parent;
  const other = B.MeshBuilder.CreateBox('other', {}, scene);
  const mat = new B.StandardMaterial('shared', scene);
  const tex = B.RawTexture.CreateRGBATexture(new Uint8Array([255, 0, 0, 255]), 1, 1, scene);
  mat.diffuseTexture = tex; parent.material = mat; other.material = mat;
  scene.render();
  parent.dispose();
  out('dispose.default', { parentDisposed: parent.isDisposed(), childDisposed: child.isDisposed(), materialInScene: scene.materials.includes(mat), textureInScene: scene.textures.includes(tex), otherStillHasMaterial: other.material === mat });
  const p2 = B.MeshBuilder.CreateBox('p2', {}, scene); const c2 = B.MeshBuilder.CreateBox('c2', {}, scene); c2.parent = p2;
  const m2 = new B.StandardMaterial('m2', scene); const t2 = B.RawTexture.CreateRGBATexture(new Uint8Array(4), 1, 1, scene); m2.diffuseTexture = t2; p2.material = m2;
  p2.dispose(true, true);
  out('dispose.doNotRecurse_true_disposeMaterialAndTextures_true', { childDisposed: c2.isDisposed(), childParent: c2.parent ? c2.parent.name : null, materialInScene: scene.materials.includes(m2), textureInScene: scene.textures.includes(t2) });
  engine.dispose();
}

// 9. Culling strategy default
{
  const { engine, scene } = fresh();
  const m = B.MeshBuilder.CreateBox('m', {}, scene);
  const names = Object.keys(B.AbstractMesh).filter((k) => k.startsWith('CULLINGSTRATEGY_') && B.AbstractMesh[k] === m.cullingStrategy);
  out('cullingStrategy.default', { value: m.cullingStrategy, names });
  engine.dispose();
}

// 10. ShadowGenerator default filter
{
  const { engine, scene } = fresh();
  const light = new B.DirectionalLight('d', new B.Vector3(0, -1, 0), scene);
  const sg = new B.ShadowGenerator(512, light);
  const filters = Object.keys(B.ShadowGenerator).filter((k) => k.startsWith('FILTER_') && B.ShadowGenerator[k] === sg.filter);
  out('shadowGenerator.defaultFilter', { value: sg.filter, names: filters, useExponentialShadowMap: sg.useExponentialShadowMap, usePoissonSampling: sg.usePoissonSampling });
  engine.dispose();
}

// 11. Instance with a negative scale (different determinant)
{
  const { engine, scene } = fresh();
  const src = B.MeshBuilder.CreateBox('src', {}, scene);
  const mat = new B.StandardMaterial('m', scene); src.material = mat;
  const ok = src.createInstance('ok'); ok.position.x = 2;
  const flip = src.createInstance('flip'); flip.position.x = -2; flip.scaling.x = -1;
  scene.render();
  const batch = src._getInstancesRenderList(0);
  const visible = batch.visibleInstances[scene.activeCamera.uniqueId] ?? batch.visibleInstances[0] ?? batch.visibleInstances.defaultRenderId;
  out('instance.negativeScale', {
    instancesInBatch: visible ? visible.map((m) => m.name) : null,
    flipActsAsRegularMesh: flip._internalAbstractMeshDataInfo._actAsRegularMesh,
    materialBackFaceCulling: mat.backFaceCulling,
    sideOrientation: mat.sideOrientation,
  });
  engine.dispose();
}

// 12. rotation vs rotationQuaternion
{
  const { engine, scene } = fresh();
  const m = new B.TransformNode('t', scene);
  m.rotation.y = Math.PI / 2; m.computeWorldMatrix(true);
  const before = m.getWorldMatrix().m[0].toFixed(3);
  m.rotationQuaternion = B.Quaternion.Identity();
  m.rotation.y = Math.PI; m.computeWorldMatrix(true);
  const after = m.getWorldMatrix().m[0].toFixed(3);
  out('rotation.ignoredOnceQuaternionSet', { m0_withRotationOnly: before, m0_afterQuaternionIdentityThenRotationPI: after, rotationYStillReads: m.rotation.y.toFixed(3) });
  engine.dispose();
}

// 13. World matrix freshness after a position change, before render
{
  const { engine, scene } = fresh();
  const m = B.MeshBuilder.CreateBox('m', {}, scene);
  scene.render();
  m.position.x += 5;
  const cached = m.getWorldMatrix().m[12];
  const absBefore = m.absolutePosition.x;
  m.computeWorldMatrix(true);
  out('worldMatrix.afterPositionChangeBeforeRender', { getWorldMatrix_tx: cached, absolutePosition_x: absBefore, afterComputeWorldMatrix_tx: m.getWorldMatrix().m[12] });
  engine.dispose();
}

// 14. parent = vs setParent
{
  const { engine, scene } = fresh();
  const p = new B.TransformNode('p', scene); p.position.set(10, 0, 0); p.computeWorldMatrix(true);
  const a = new B.TransformNode('a', scene); a.position.set(1, 0, 0); a.computeWorldMatrix(true);
  const b = new B.TransformNode('b', scene); b.position.set(1, 0, 0); b.computeWorldMatrix(true);
  a.parent = p; a.computeWorldMatrix(true);
  b.setParent(p); b.computeWorldMatrix(true);
  out('parenting', { parentAssign: { localX: a.position.x, worldX: a.getAbsolutePosition().x }, setParent: { localX: b.position.x, worldX: b.getAbsolutePosition().x } });
  engine.dispose();
}

// 15. Picking a mesh hidden from the camera by layerMask
{
  const { engine, scene, camera } = fresh();
  const m = B.MeshBuilder.CreateBox('m', {}, scene);
  m.layerMask = 0x10000000; // camera default 0x0FFFFFFF
  scene.render();
  const ray = new B.Ray(new B.Vector3(0, 0, -10), new B.Vector3(0, 0, 1), 100);
  const hit = scene.pickWithRay(ray);
  out('pick.layerMaskHidden', { cameraLayerMask: '0x' + camera.layerMask.toString(16), meshLayerMask: '0x' + m.layerMask.toString(16), activeMeshes: scene.getActiveMeshes().length, pickWithRayHit: hit?.hit ?? false, pickedMesh: hit?.pickedMesh?.name ?? null });
  engine.dispose();
}

// 16. Instance shares geometry; bounding info and children
{
  const { engine, scene } = fresh();
  const src = B.MeshBuilder.CreateBox('src', { size: 1 }, scene);
  const inst = src.createInstance('i');
  const child = B.MeshBuilder.CreateBox('child', { size: 1 }, scene); child.parent = src; child.position.x = 10;
  src.computeWorldMatrix(true); child.computeWorldMatrix(true);
  const bi = src.getBoundingInfo();
  const h = src.getHierarchyBoundingVectors();
  out('instance.sharesGeometry', { sameGeometry: inst.geometry === src.geometry, sameMaterial: inst.material === src.material });
  out('boundingInfo.children', { ownMaxX: bi.boundingBox.maximumWorld.x, hierarchyMaxX: h.max.x });
  engine.dispose();
}

// 17. ArcRotateCamera beta clamp
{
  const { engine, scene } = fresh();
  const c = new B.ArcRotateCamera('arc', 0, 0, 10, B.Vector3.Zero(), scene);
  out('arcRotate.betaLimits', { lowerBetaLimit: c.lowerBetaLimit, upperBetaLimit: c.upperBetaLimit, betaAfterCreateWith0: c.beta });
  c.beta = -1; c.update?.(); scene.activeCamera = c; scene.render();
  out('arcRotate.betaAfterSetMinus1AndRender', c.beta);
  engine.dispose();
}
