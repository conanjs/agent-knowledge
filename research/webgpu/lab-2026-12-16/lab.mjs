// WebGPU behaviour lab, run once on 2026-12-16. Each probe prints "P<n> <what>: <observed>".
import { create, globals } from 'webgpu';
import { createRequire } from 'node:module';
Object.assign(globalThis, globals);
const require = createRequire(import.meta.url);
console.log('ENV node', process.version, 'webgpu', require('webgpu/package.json').version, process.platform, process.arch);
const gpu = create([]);
const adapter = await gpu.requestAdapter();
console.log('ENV adapter', adapter.info.vendor, adapter.info.architecture, '|', adapter.info.description);
const device = await adapter.requestDevice();
let uncaptured = [];
device.addEventListener('uncapturederror', (e) => uncaptured.push(e.error.constructor.name + ': ' + e.error.message.split('\n')[0]));

// P1: an invalid descriptor does not throw; the object comes back and the error arrives through the error scope.
device.pushErrorScope('validation');
let threw = false, buf;
try { buf = device.createBuffer({ size: 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.MAP_WRITE }); } catch (e) { threw = true; }
const e1 = await device.popErrorScope();
console.log('P1 createBuffer(MAP_READ|MAP_WRITE): threw =', threw, '| returned', buf?.constructor.name, '| scope error =', e1?.constructor.name, '|', e1?.message.split('\n')[0]);

// P2: with no error scope, the same error goes to the uncapturederror event.
device.createBuffer({ size: 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.MAP_WRITE });
await device.queue.onSubmittedWorkDone();
await new Promise((r) => setTimeout(r, 50));
console.log('P2 uncapturederror events =', uncaptured.length, '|', uncaptured[0]);

// P3: a WGSL compile error does not throw; getCompilationInfo reports it with line and column.
device.pushErrorScope('validation');
const bad = device.createShaderModule({ code: 'fn f() -> f32 {\n  let x: f32 = 1;\n  let y: i32 = x;\n  return x;\n}' });
const info = await bad.getCompilationInfo();
const e3 = await device.popErrorScope();
console.log('P3 bad WGSL: messages =', info.messages.length, '|', info.messages.map((m) => `${m.type} ${m.lineNum}:${m.linePos} ${m.message}`).join(' || '), '| scope error =', e3?.constructor.name);

// P4: struct layout. A struct { a: f32, b: vec3f, c: f32 } in a storage buffer: write 0..N floats, read fields in a compute shader.
const wgsl = `
struct S { a: f32, b: vec3f, c: f32 }
@group(0) @binding(0) var<storage, read> src: S;
@group(0) @binding(1) var<storage, read_write> dst: array<f32, 5>;
@compute @workgroup_size(1) fn main() {
  dst[0] = src.a; dst[1] = src.b.x; dst[2] = src.b.y; dst[3] = src.b.z; dst[4] = src.c;
}`;
const mod = device.createShaderModule({ code: wgsl });
const pipe = device.createComputePipeline({ layout: 'auto', compute: { module: mod, entryPoint: 'main' } });
const srcBuf = device.createBuffer({ size: 32, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
device.queue.writeBuffer(srcBuf, 0, new Float32Array([0, 1, 2, 3, 4, 5, 6, 7]));
const dstBuf = device.createBuffer({ size: 20, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
const readBuf = device.createBuffer({ size: 20, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
const bg = device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: srcBuf } }, { binding: 1, resource: { buffer: dstBuf } }] });
const enc = device.createCommandEncoder();
const pass = enc.beginComputePass(); pass.setPipeline(pipe); pass.setBindGroup(0, bg); pass.dispatchWorkgroups(1); pass.end();
enc.copyBufferToBuffer(dstBuf, 0, readBuf, 0, 20);
device.queue.submit([enc.finish()]);
await readBuf.mapAsync(GPUMapMode.READ);
console.log('P4 struct{a:f32,b:vec3f,c:f32} fed floats 0..7 at 4-byte steps: a,b.x,b.y,b.z,c =', Array.from(new Float32Array(readBuf.getMappedRange().slice(0))).join(','));
readBuf.unmap();

// P5: the same struct bound to a 20-byte buffer (5 floats, no padding) is rejected at bind group creation.
device.pushErrorScope('validation');
const small = device.createBuffer({ size: 20, usage: GPUBufferUsage.STORAGE });
device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: small } }, { binding: 1, resource: { buffer: dstBuf } }] });
const e5 = await device.popErrorScope();
console.log('P5 20-byte buffer for S:', e5 ? e5.constructor.name + ' | ' + e5.message.split('\n')[0] : 'no error');

// P6: writeBuffer with a byte size that is not a multiple of 4.
device.pushErrorScope('validation');
let t6 = 'no throw';
try { device.queue.writeBuffer(srcBuf, 0, new Uint8Array(6)); } catch (e) { t6 = 'threw ' + e.name + ': ' + e.message.split('\n')[0]; }
const e6 = await device.popErrorScope();
console.log('P6 writeBuffer of 6 bytes:', t6, '| scope error =', e6 ? e6.constructor.name + ' | ' + e6.message.split('\n')[0] : 'none');

// P7: using a mapped buffer in a submit is an error; getMappedRange after unmap gives a detached ArrayBuffer.
const mbuf = device.createBuffer({ size: 16, usage: GPUBufferUsage.COPY_SRC | GPUBufferUsage.MAP_WRITE, mappedAtCreation: true });
const range = mbuf.getMappedRange();
new Float32Array(range).set([1, 2, 3, 4]);
device.pushErrorScope('validation');
const enc7 = device.createCommandEncoder(); enc7.copyBufferToBuffer(mbuf, 0, srcBuf, 0, 16);
device.queue.submit([enc7.finish()]);
const e7 = await device.popErrorScope();
mbuf.unmap();
console.log('P7 submit while source buffer is mapped:', e7 ? e7.constructor.name + ' | ' + e7.message.split('\n')[0] : 'no error', '| ArrayBuffer byteLength after unmap =', range.byteLength);

// P8: sync against async pipeline creation: time until each call returns to JavaScript, for a fresh shader each.
const shader = (k) => `@group(0) @binding(0) var<storage, read_write> d: array<f32>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  var v = d[id.x]; for (var i = 0u; i < 64u; i++) { v = sin(v) * ${k}.5 + cos(v * f32(i)); } d[id.x] = v; }`;
let t = performance.now();
device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ code: shader(1) }), entryPoint: 'main' } });
const syncReturn = performance.now() - t;
t = performance.now();
const p = device.createComputePipelineAsync({ layout: 'auto', compute: { module: device.createShaderModule({ code: shader(2) }), entryPoint: 'main' } });
const asyncReturn = performance.now() - t;
await p; const asyncResolve = performance.now() - t;
console.log('P8 createComputePipeline returned after', syncReturn.toFixed(1), 'ms | createComputePipelineAsync returned after', asyncReturn.toFixed(1), 'ms and resolved after', asyncResolve.toFixed(1), 'ms');

// P9: a failing async pipeline rejects with GPUPipelineError; the sync one returns an object and raises a validation error.
let r9;
try { await device.createComputePipelineAsync({ layout: 'auto', compute: { module: mod, entryPoint: 'nope' } }); r9 = 'resolved'; } catch (e) { r9 = `${e.constructor.name} reason=${e.reason}`; }
device.pushErrorScope('validation');
const badPipe = device.createComputePipeline({ layout: 'auto', compute: { module: mod, entryPoint: 'nope' } });
const e9 = await device.popErrorScope();
console.log('P9 missing entry point: async ->', r9, '| sync -> returned', badPipe.constructor.name, 'and scope error', e9?.constructor.name);

// P10: dispatch above the limit; out-of-bounds array index in a shader does not crash.
device.pushErrorScope('validation');
const enc10 = device.createCommandEncoder(); const pass10 = enc10.beginComputePass(); pass10.setPipeline(pipe); pass10.setBindGroup(0, bg);
pass10.dispatchWorkgroups(device.limits.maxComputeWorkgroupsPerDimension + 1); pass10.end(); enc10.finish();
const e10 = await device.popErrorScope();
console.log('P10 dispatchWorkgroups(', device.limits.maxComputeWorkgroupsPerDimension + 1, '):', e10 ? e10.constructor.name + ' | ' + e10.message.split('\n')[0] : 'no error');

// P11: device.destroy() resolves device.lost with reason "destroyed"; later calls do not throw.
uncaptured = [];
device.destroy();
const lost = await device.lost;
let t11 = 'no throw';
try { device.createBuffer({ size: 4, usage: GPUBufferUsage.UNIFORM }); } catch (e) { t11 = 'threw ' + e.name; }
await new Promise((r) => setTimeout(r, 50));
console.log('P11 after destroy(): lost.reason =', JSON.stringify(lost.reason), '| createBuffer:', t11, '| uncapturederror events =', uncaptured.length);

// P12: a second requestDevice() on the same adapter.
let r12;
try { const d2 = await adapter.requestDevice(); r12 = 'resolved; lost already? ' + (await Promise.race([d2.lost.then((l) => 'yes, reason=' + JSON.stringify(l.reason) + ' message=' + l.message), new Promise((r) => setTimeout(() => r('no'), 200))])); } catch (e) { r12 = 'rejected ' + e.name + ': ' + e.message.split('\n')[0]; }
console.log('P12 second requestDevice() on a consumed adapter:', r12);
process.exit(0);
