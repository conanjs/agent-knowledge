// R4 lab candidates that need no GPU (animation and raycasting run on the CPU):
// a crossfade into an action of weight 0, instances moved after the first raycast, and a raycast
// right after moving the camera without updating its matrixWorld.
import * as THREE from 'three';
console.log(`three r${THREE.REVISION}, node ${process.version}`);
// R4a: crossFadeTo into an action whose weight is 0 (rest position x = 0; clip A holds x = 10, clip B x = 20)
function crossfade(targetWeight) {
  const obj = new THREE.Object3D(); obj.name = 'box';
  const clip = (name, x) => new THREE.AnimationClip(name, 1, [new THREE.NumberKeyframeTrack('box.position[x]', [0, 1], [x, x])]);
  const mixer = new THREE.AnimationMixer(obj);
  const a = mixer.clipAction(clip('A', 10)), b = mixer.clipAction(clip('B', 20));
  b.setEffectiveWeight(targetWeight); a.play(); b.play(); mixer.update(0.1);
  const before = obj.position.x;
  a.crossFadeTo(b, 0.5, false);
  const xs = []; for (let i = 0; i < 6; i++) { mixer.update(0.1); xs.push(+obj.position.x.toFixed(2)); }
  return { before, during: xs, aEnabled: a.enabled, bEffectiveWeight: b.getEffectiveWeight() };
}
console.log('crossfade into weight 0:', JSON.stringify(crossfade(0)));
console.log('crossfade into weight 1:', JSON.stringify(crossfade(1)));
// R4b: InstancedMesh raycast after setMatrixAt, before and after computeBoundingSphere()
{
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 1);
  const ray = new THREE.Raycaster(new THREE.Vector3(0, 0, 10), new THREE.Vector3(0, 0, -1));
  const first = ray.intersectObject(im).length;                     // computes the bounding sphere at x = 0
  im.setMatrixAt(0, new THREE.Matrix4().makeTranslation(50, 0, 0)); im.instanceMatrix.needsUpdate = true;
  ray.set(new THREE.Vector3(50, 0, 10), new THREE.Vector3(0, 0, -1));
  const moved = ray.intersectObject(im).length;
  im.computeBoundingSphere(); const recomputed = ray.intersectObject(im).map((h) => h.instanceId);
  console.log('instanced raycast hits: at origin', first, '| moved, no recompute', moved, '| after computeBoundingSphere instanceIds', JSON.stringify(recomputed));
}
// R4c: setFromCamera right after moving the camera, before any render or updateMatrixWorld()
{
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()); mesh.position.x = 30; mesh.updateMatrixWorld();
  const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 100); cam.position.set(0, 0, 10); cam.updateMatrixWorld();
  cam.position.set(30, 0, 10);                                       // moved, matrixWorld not updated
  const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(0, 0), cam);
  const stale = ray.intersectObject(mesh).length; const staleOrigin = ray.ray.origin.toArray();
  cam.updateMatrixWorld(); ray.setFromCamera(new THREE.Vector2(0, 0), cam);
  console.log('camera moved: hits with stale matrixWorld', stale, 'ray origin', JSON.stringify(staleOrigin), '| after updateMatrixWorld hits', ray.intersectObject(mesh).length, 'ray origin', JSON.stringify(ray.ray.origin.toArray()));
}
// R4d: a ray along the diagonal shared by a box face's two triangles, and one off the diagonal
{
  const box = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  const hits = (x, y) => JSON.stringify(new THREE.Raycaster(new THREE.Vector3(x, y, 10), new THREE.Vector3(0, 0, -1)).intersectObject(box).map((h) => [h.distance, h.faceIndex]));
  console.log('box face hits [distance, faceIndex]: on the diagonal (0,0)', hits(0, 0), '| off it (0.2,0.1)', hits(0.2, 0.1));
}
