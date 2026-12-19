// R1 lab candidates: stale world matrices, updateMatrixWorld vs updateWorldMatrix, attach vs add,
// OrthographicCamera near = 0 vs PerspectiveCamera near = 0 (depth mapping from the projection matrix).
import * as THREE from 'three';
const fmt = (v) => `(${v.x.toFixed(3)}, ${v.y.toFixed(3)}, ${v.z.toFixed(3)})`;
console.log(`three r${THREE.REVISION}, node ${process.version}`);

// 1. matrixWorld between renders
const scene = new THREE.Scene();
const parent = new THREE.Object3D(); const child = new THREE.Object3D();
child.position.set(1, 0, 0); parent.add(child); scene.add(parent);
scene.updateMatrixWorld();                       // what render() does once per frame
parent.position.set(10, 0, 0);                   // move after the "render"
const fromMatrix = new THREE.Vector3().setFromMatrixPosition(child.matrixWorld);
console.log('1 after moving parent, child.matrixWorld position =', fmt(fromMatrix), '(stale)');

// 2. child.updateMatrixWorld() after moving the parent
child.updateMatrixWorld();
console.log('2 child.updateMatrixWorld() ->', fmt(new THREE.Vector3().setFromMatrixPosition(child.matrixWorld)));
child.updateWorldMatrix(true, false);
console.log('2 child.updateWorldMatrix(true,false) ->', fmt(new THREE.Vector3().setFromMatrixPosition(child.matrixWorld)));
parent.position.set(20, 0, 0);
console.log('2 getWorldPosition() after moving parent to x=20 ->', fmt(child.getWorldPosition(new THREE.Vector3())));

// 3. add vs attach under a scaled, moved parent
const big = new THREE.Object3D(); big.position.set(5, 0, 0); big.scale.setScalar(2); scene.add(big);
const a = new THREE.Object3D(); a.position.set(1, 1, 0); scene.add(a);
const b = new THREE.Object3D(); b.position.set(1, 1, 0); scene.add(b);
scene.updateMatrixWorld(true);
big.add(a);  big.attach(b); scene.updateMatrixWorld(true);
console.log('3 add:    local', fmt(a.position), 'world', fmt(a.getWorldPosition(new THREE.Vector3())));
console.log('3 attach: local', fmt(b.position), 'world', fmt(b.getWorldPosition(new THREE.Vector3())), 'scale', fmt(b.scale));

// 4. near = 0: NDC depth of points at distances 1, 10, 100 in front of each camera
function ndcDepths(cam) {
  cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  return [1, 10, 100].map((d) => new THREE.Vector3(0, 0, -d).project(cam).z.toFixed(6));
}
console.log('4 Orthographic near=0.1 depths', ndcDepths(new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1000)).join(' '));
console.log('4 Orthographic near=0   depths', ndcDepths(new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1000)).join(' '));
console.log('4 Perspective  near=0.1 depths', ndcDepths(new THREE.PerspectiveCamera(50, 1, 0.1, 1000)).join(' '));
console.log('4 Perspective  near=0   depths', ndcDepths(new THREE.PerspectiveCamera(50, 1, 0, 1000)).join(' '));

// 5. zoom without updateProjectionMatrix
const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
const before = cam.projectionMatrix.elements[0];
cam.zoom = 2; const stale = cam.projectionMatrix.elements[0];
cam.updateProjectionMatrix();
console.log('5 projectionMatrix[0]: before', before.toFixed(4), 'after zoom=2 without update', stale.toFixed(4), 'after update', cam.projectionMatrix.elements[0].toFixed(4));
