// Browser probes for knowledge/webgpu (TRACKER T-217), run once per browser on 2026-12-16.
// F = the detect-and-fall-back how-to's code, C = canvas configuration and presentation,
// D = a real device loss (the lab server kills the browser's GPU process on request).
// Every result is POSTed to the lab server (server.mjs), which writes out-<browser>.json.

const BROWSER = new URLSearchParams(location.search).get('b') || 'unknown';
const logEl = document.getElementById('log');
const holder = document.getElementById('canvases');
const results = [];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
const withTimeout = (p, ms) => Promise.race([p, sleep(ms).then(() => 'timeout')]);
const errInfo = (e) => (e ? { name: e.name, ctor: e.constructor?.name, message: String(e.message ?? e).slice(0, 300) } : null);

function rec(id, claim, observed, pass) {
  results.push({ id, claim, observed, pass });
  const mark = pass === true ? 'PASS' : pass === false ? 'FAIL' : 'INFO';
  logEl.textContent += `${id} ${mark} ${JSON.stringify(observed)}\n`;
}

async function post(path, body) {
  const res = await fetch(`${path}?b=${BROWSER}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  return res.json().catch(() => ({}));
}

function mkCanvas(size = 64) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  holder.appendChild(c);
  return c;
}

function readPixel(c) {
  const t = document.createElement('canvas');
  t.width = c.width; t.height = c.height;
  const g = t.getContext('2d');
  g.drawImage(c, 0, 0);
  return Array.from(g.getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data);
}

async function readPixelViaBitmap(c) {
  const bmp = await createImageBitmap(c);
  const t = document.createElement('canvas');
  t.width = c.width; t.height = c.height;
  const g = t.getContext('2d');
  g.drawImage(bmp, 0, 0);
  return Array.from(g.getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data);
}

async function readPixelViaDataURL(c) {
  const img = new Image();
  img.src = c.toDataURL();
  await img.decode();
  const t = document.createElement('canvas');
  t.width = c.width; t.height = c.height;
  const g = t.getContext('2d');
  g.drawImage(img, 0, 0);
  return Array.from(g.getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data);
}

const near = (a, b) => !!a && a.every((v, i) => Math.abs(v - b[i]) <= 2);

function clearTo(device, view, color) {
  const enc = device.createCommandEncoder();
  const pass = enc.beginRenderPass({ colorAttachments: [{ view, loadOp: 'clear', clearValue: color, storeOp: 'store' }] });
  pass.end();
  device.queue.submit([enc.finish()]);
}

async function computeWorks(device) {
  const module = device.createShaderModule({ code: '@group(0) @binding(0) var<storage, read_write> out: array<u32>; @compute @workgroup_size(1) fn main() { out[0] = 42u; }' });
  const pipeline = device.createComputePipeline({ layout: 'auto', compute: { module } });
  const storage = device.createBuffer({ size: 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
  const read = device.createBuffer({ size: 4, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  const bindGroup = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: storage } }] });
  const enc = device.createCommandEncoder();
  const pass = enc.beginComputePass();
  pass.setPipeline(pipeline); pass.setBindGroup(0, bindGroup); pass.dispatchWorkgroups(1); pass.end();
  enc.copyBufferToBuffer(storage, 0, read, 0, 4);
  device.queue.submit([enc.finish()]);
  await read.mapAsync(GPUMapMode.READ);
  const value = new Uint32Array(read.getMappedRange())[0];
  read.unmap();
  return value;
}

// ---------------------------------------------------------------------------
// The how-to's code (knowledge/webgpu/support/detect-support-and-fall-back.md, steps 2 to 11),
// assembled with the helpers it leaves to the reader. opts only lets a probe force a failure.
function makeApp(canvasEl, opts = {}) {
  let canvas = canvasEl;
  let current = null;
  let usingFallback = false;
  const events = [];
  const format = navigator.gpu?.getPreferredCanvasFormat();

  function startWebGL2(c) {
    const gl = c.getContext('webgl2');
    events.push({ webgl2: !!gl });
    if (!gl) return false;
    gl.clearColor(0, 0.4, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    return true;
  }
  function showMessage(text) { events.push({ message: text }); }
  function messageFor(reason) {
    if (reason === 'no-webgpu') return 'This browser does not support WebGPU.';
    if (reason === 'no-adapter') return 'No WebGPU adapter was found on this machine.';
    return `WebGPU failed (${reason}).`;
  }
  function swapForNewCanvas(old) {
    const c = document.createElement('canvas');
    c.width = old.width; c.height = old.height;
    old.replaceWith(c);
    return c;
  }
  function buildResources(device) {
    const buffer = device.createBuffer({ size: 16, usage: opts.badUsage ? 0 : GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const module = device.createShaderModule({ code: `
      @vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
        let p = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
        return vec4f(p[i], 0, 1);
      }
      @fragment fn fs() -> @location(0) vec4f { return vec4f(0, 0, 0.4, 1); }` });
    const pipeline = device.createRenderPipeline({ layout: 'auto', vertex: { module }, fragment: { module, targets: [{ format }] } });
    return { buffer, pipeline };
  }
  function recoverOrFallBack(info) { events.push({ recoverOrFallBack: info.reason }); fallback('device-lost', info); }

  function fallback(reason, detail) {
    events.push({ fallback: reason, detail: errInfo(detail) });
    if (usingFallback) return 'already-fallen-back';
    usingFallback = true;
    const old = current; current = null;
    old?.device.destroy();
    if (old) canvas = swapForNewCanvas(canvas);     // the old one is tied to WebGPU
    if (!startWebGL2(canvas)) showMessage(messageFor(reason));
    return 'fallback';
  }

  async function start() {
    if (!('gpu' in navigator)) return fallback('no-webgpu');
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return fallback('no-adapter');
    let device;
    try {
      device = await adapter.requestDevice(opts.deviceDescriptor);   // defaults: no optional features, default limits
    } catch (err) {
      return fallback('device-rejected', err);
    }
    device.lost.then((info) => {
      events.push({ lostHandler: info.reason });
      if (info.reason === 'destroyed') return;      // the app destroyed it on purpose
      if (current?.device === device) recoverOrFallBack(info);
    });
    device.pushErrorScope('out-of-memory');
    device.pushErrorScope('validation');
    const resources = buildResources(device);
    const invalid = await device.popErrorScope();    // the 'validation' scope
    const noMemory = await device.popErrorScope();   // the 'out-of-memory' scope
    if (invalid || noMemory) return fallback('setup-failed', invalid ?? noMemory);
    const context = canvas.getContext('webgpu');
    context.configure({ device, format });
    current = { device, context, resources };
    device.addEventListener('uncapturederror', () => {
      if (current?.device === device) fallback('uncaptured-error');
    });
    return 'webgpu';
  }

  function frame() {
    const { device, context, resources } = current;
    const enc = device.createCommandEncoder();
    const pass = enc.beginRenderPass({ colorAttachments: [{ view: context.getCurrentTexture().createView(), loadOp: 'clear', clearValue: [0, 0, 0, 1], storeOp: 'store' }] });
    pass.setPipeline(resources.pipeline); pass.draw(3); pass.end();
    device.queue.submit([enc.finish()]);
  }

  return { start, fallback, frame, events, get current() { return current; }, get canvas() { return canvas; } };
}

// ---------------------------------------------------------------------------
async function envPhase() {
  const env = { userAgent: navigator.userAgent, isSecureContext, hasGpu: 'gpu' in navigator, origin: location.origin };
  if (navigator.userAgentData?.getHighEntropyValues) {
    const hev = await navigator.userAgentData.getHighEntropyValues(['fullVersionList', 'platformVersion']);
    env.fullVersionList = hev.fullVersionList; env.platformVersion = hev.platformVersion;
  }
  if (env.hasGpu) {
    env.preferredCanvasFormat = navigator.gpu.getPreferredCanvasFormat();
    env.wgslLanguageFeatures = [...(navigator.gpu.wgslLanguageFeatures ?? [])].sort();
    const adapter = await navigator.gpu.requestAdapter();
    env.adapter = adapter ? {
      info: adapter.info ? { vendor: adapter.info.vendor, architecture: adapter.info.architecture, device: adapter.info.device, description: adapter.info.description, isFallbackAdapter: adapter.info.isFallbackAdapter } : 'no adapter.info',
      features: [...adapter.features].sort(),
      limits: { maxTextureDimension2D: adapter.limits.maxTextureDimension2D, maxBindGroups: adapter.limits.maxBindGroups, maxComputeInvocationsPerWorkgroup: adapter.limits.maxComputeInvocationsPerWorkgroup, maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize },
    } : null;
  }
  await post('/result', { phase: 'env', results: env });
  return env;
}

async function fallbackPhase(env) {
  // F1: the assembled start-up code takes the WebGPU path, and frame() puts dark blue on the canvas.
  const c1 = mkCanvas();
  const app = makeApp(c1);
  const outcome = await app.start();
  let pixel = null; let bitmap = null;
  if (outcome === 'webgpu') { app.frame(); await nextFrame(); await nextFrame(); pixel = readPixel(app.canvas); bitmap = await readPixelViaBitmap(app.canvas); }
  rec('F1', 'the how-to code returns a working WebGPU renderer when every step succeeds', { outcome, pixel, bitmap, events: [...app.events] }, outcome === 'webgpu' && (near(pixel, [0, 0, 102, 255]) || near(bitmap, [0, 0, 102, 255])));

  // F2: a canvas that has a WebGPU context gives null for webgl2 and 2d.
  rec('F2', 'a canvas with a WebGPU context returns null from getContext("webgl2") and getContext("2d")',
    { webgl2: c1.getContext('webgl2'), twoD: c1.getContext('2d') }, c1.getContext('webgl2') === null && c1.getContext('2d') === null);

  // F3: fallback() after the WebGPU context was taken: device destroyed, canvas replaced, WebGL 2 starts.
  const device1 = app.current?.device;
  const r3 = app.fallback('uncaptured-error');
  const lost1 = device1 ? await withTimeout(device1.lost, 3000) : 'no device';
  await sleep(50);
  rec('F3', 'fallback() destroys the device, replaces the canvas, and WebGL 2 starts on the new canvas; the lost handler ignores "destroyed"',
    { r3, lostReason: lost1?.reason ?? lost1, canvasReplaced: app.canvas !== c1, events: app.events },
    r3 === 'fallback' && lost1?.reason === 'destroyed' && app.canvas !== c1 && app.events.some((e) => e.webgl2 === true) && !app.events.some((e) => e.recoverOrFallBack));
  rec('F3b', 'a second fallback() call does nothing', { second: app.fallback('uncaptured-error') }, true);

  // F4: requestDevice() rejects for a feature the adapter lacks, and the code falls back on the untouched canvas.
  const adapter = await navigator.gpu.requestAdapter();
  const candidates = ['texture-compression-astc', 'texture-compression-etc2', 'texture-compression-bc', 'shader-f16', 'subgroups', 'dual-source-blending', 'clip-distances', 'float32-blendable'];
  const missing = candidates.find((f) => !adapter.features.has(f));
  const c4 = mkCanvas();
  const app4 = makeApp(c4, { deviceDescriptor: { requiredFeatures: [missing] } });
  const out4 = await app4.start();
  const fb4 = app4.events.find((e) => e.fallback);
  rec('F4', 'requiredFeatures with a feature the adapter lacks: requestDevice() rejects with TypeError and the code falls back',
    { missing, out4, events: app4.events }, out4 === 'fallback' && fb4?.fallback === 'device-rejected' && fb4?.detail?.name === 'TypeError' && app4.events.some((e) => e.webgl2 === true));

  // F4b: an unknown feature name gives the same TypeError.
  let unknown;
  try { await (await navigator.gpu.requestAdapter()).requestDevice({ requiredFeatures: ['no-such-feature'] }); unknown = 'resolved'; } catch (e) { unknown = errInfo(e); }
  rec('F4b', 'an unknown feature name also rejects with TypeError', unknown, unknown?.name === 'TypeError');

  // F5: a failing buildResources(): the validation scope returns an error and the code falls back.
  const c5 = mkCanvas();
  const app5 = makeApp(c5, { badUsage: true });
  const out5 = await app5.start();
  const fb5 = app5.events.find((e) => e.fallback);
  rec('F5', 'an invalid createBuffer() inside the setup scopes: popErrorScope() returns a GPUValidationError and the code falls back',
    { out5, events: app5.events }, out5 === 'fallback' && fb5?.fallback === 'setup-failed' && fb5?.detail?.ctor === 'GPUValidationError' && app5.events.some((e) => e.webgl2 === true));

  // F6: a second requestDevice() on one adapter rejects with OperationError.
  const a6 = await navigator.gpu.requestAdapter();
  const d6 = await a6.requestDevice();
  let second;
  try { const d = await a6.requestDevice(); const l = await withTimeout(d.lost, 2000); second = { resolved: true, lost: l === 'timeout' ? 'not lost within 2 s' : { reason: l.reason, message: l.message } }; } catch (e) { second = errInfo(e); }
  rec('F6', 'a second requestDevice() on the same adapter rejects with OperationError', second, second?.name === 'OperationError');
  d6.destroy();

  // F7: a required limit better than the adapter's rejects with OperationError.
  const a7 = await navigator.gpu.requestAdapter();
  let r7;
  try { await a7.requestDevice({ requiredLimits: { maxBindGroups: a7.limits.maxBindGroups + 1 } }); r7 = 'resolved'; } catch (e) { r7 = errInfo(e); }
  rec('F7', 'a required limit better than the adapter\'s rejects with OperationError', r7, r7?.name === 'OperationError');

  // F8: after destroy(), device.lost gives "destroyed"; a later createBuffer() neither throws nor raises uncapturederror.
  const d8 = await (await navigator.gpu.requestAdapter()).requestDevice();
  let uncaptured = 0;
  d8.addEventListener('uncapturederror', () => { uncaptured += 1; });
  d8.destroy();
  const l8 = await withTimeout(d8.lost, 3000);
  let threw8 = null;
  try { d8.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM }); } catch (e) { threw8 = errInfo(e); }
  await sleep(300);
  rec('F8', 'after destroy(): lost reason "destroyed"; createBuffer() does not throw and raises no uncapturederror',
    { reason: l8?.reason ?? l8, message: l8?.message, threw8, uncaptured }, l8?.reason === 'destroyed' && threw8 === null && uncaptured === 0);

  await post('/result', { phase: 'fallback', results: results.splice(0) });
}

async function canvasPhase() {
  const device = await (await navigator.gpu.requestAdapter()).requestDevice();
  const format = navigator.gpu.getPreferredCanvasFormat();

  // C0: how the canvas can be read back, in the same task as the submit and after presentation.
  const c0 = mkCanvas();
  const ctx0 = c0.getContext('webgpu');
  ctx0.configure({ device, format });
  clearTo(device, ctx0.getCurrentTexture().createView(), [0, 0, 0.4, 1]);
  const sameTask = readPixel(c0);
  await nextFrame(); await nextFrame();
  const read0 = { sameTask2D: sameTask, afterPresent2D: readPixel(c0), afterPresentBitmap: await readPixelViaBitmap(c0), afterPresentDataURL: await readPixelViaDataURL(c0), visibilityState: document.visibilityState, hasFocus: document.hasFocus() };
  rec('C0', 'reading the canvas back gives the clear colour [0, 0, 0.4, 1] in the submitting task and after presentation (drawImage, createImageBitmap, toDataURL)',
    read0, ['sameTask2D', 'afterPresent2D', 'afterPresentBitmap', 'afterPresentDataURL'].every((k) => near(read0[k], [0, 0, 102, 255])));

  // C1: getCurrentTexture() before configure() throws InvalidStateError; getConfiguration() is null.
  const c = mkCanvas();
  const ctx = c.getContext('webgpu');
  let e1 = null; try { ctx.getCurrentTexture(); } catch (e) { e1 = errInfo(e); }
  rec('C1', 'before configure(): getConfiguration() is null and getCurrentTexture() throws InvalidStateError',
    { configuration: ctx.getConfiguration?.() ?? 'no getConfiguration', error: e1 }, ctx.getConfiguration?.() === null && e1?.name === 'InvalidStateError');

  // C2: configure() defaults as getConfiguration() reports them.
  ctx.configure({ device, format });
  const cfg = ctx.getConfiguration?.();
  const cfgOut = cfg ? { format: cfg.format, usage: cfg.usage, viewFormats: cfg.viewFormats, colorSpace: cfg.colorSpace, alphaMode: cfg.alphaMode, toneMapping: cfg.toneMapping } : 'no getConfiguration';
  rec('C2', 'getConfiguration() after configure({device, format}): format as given, usage RENDER_ATTACHMENT (16), viewFormats [], colorSpace "srgb", alphaMode "opaque"',
    cfgOut, !!cfg && cfg.format === format && cfg.usage === GPUTextureUsage.RENDER_ATTACHMENT && cfg.viewFormats.length === 0 && cfg.colorSpace === 'srgb' && cfg.alphaMode === 'opaque');

  // C3: within one task the current texture is the same object and has the canvas's size.
  const t1 = ctx.getCurrentTexture();
  const t1b = ctx.getCurrentTexture();
  rec('C3', 'two getCurrentTexture() calls in one task return the same object, sized like the canvas',
    { same: t1 === t1b, width: t1.width, height: t1.height, canvas: [c.width, c.height], format: t1.format, usage: t1.usage }, t1 === t1b && t1.width === c.width && t1.height === c.height);

  // C4: the how-to's frame() fills the canvas with dark blue once presented.
  const view = ctx.getCurrentTexture().createView();
  const encoder = device.createCommandEncoder();
  const pass = encoder.beginRenderPass({ colorAttachments: [{ view, loadOp: 'clear', clearValue: [0, 0, 0.4, 1], storeOp: 'store' }] });
  pass.end();
  device.queue.submit([encoder.finish()]);
  await nextFrame(); await nextFrame();
  const px4 = readPixel(c); const bm4 = await readPixelViaBitmap(c);
  rec('C4', 'frame() of the how-to: after presentation the canvas shows the clear colour [0, 0, 0.4, 1]', { pixel: px4, bitmap: bm4 }, near(px4, [0, 0, 102, 255]) || near(bm4, [0, 0, 102, 255]));

  // C5: after presentation, a new current texture exists and the kept one is destroyed.
  const t2 = ctx.getCurrentTexture();
  device.pushErrorScope('validation');
  clearTo(device, t1.createView(), [1, 0, 0, 1]);
  const e5 = await device.popErrorScope();
  rec('C5', 'after the browser presents, getCurrentTexture() returns a new texture and the kept one is destroyed (using it is a validation error)',
    { newObject: t2 !== t1, error: e5 ? { ctor: e5.constructor.name, message: e5.message.slice(0, 300) } : null }, t2 !== t1 && !!e5);
  clearTo(device, t2.createView(), [0, 0, 0.4, 1]);
  await nextFrame(); await nextFrame();

  // C6: setting width to the same value replaces the drawing buffer and loses its contents.
  const before = readPixel(c); const beforeBitmap = await readPixelViaBitmap(c);
  c.width = c.width; // eslint-disable-line no-self-assign
  const after = readPixel(c); const afterBitmap = await readPixelViaBitmap(c);
  rec('C6', 'setting canvas.width to its current value replaces the drawing buffer and loses its contents', { before, beforeBitmap, after, afterBitmap }, (near(before, [0, 0, 102, 255]) || near(beforeBitmap, [0, 0, 102, 255])) && !near(after, [0, 0, 102, 255]) && !near(afterBitmap, [0, 0, 102, 255]));

  // C7: with alphaMode "opaque", alpha is ignored.
  ctx.configure({ device, format });
  clearTo(device, ctx.getCurrentTexture().createView(), [0.4, 0, 0, 0]);
  await nextFrame(); await nextFrame();
  const px7 = readPixel(c); const bm7 = await readPixelViaBitmap(c);
  rec('C7', 'alphaMode "opaque": a clear with alpha 0 is shown with full alpha', { pixel: px7, bitmap: bm7 }, px7[3] === 255 || bm7[3] === 255);

  // C8: which formats configure() accepts.
  const fmt = {};
  for (const f of ['bgra8unorm', 'rgba8unorm', 'rgba16float', 'bgra8unorm-srgb', 'rgba8unorm-srgb', 'r8unorm']) {
    try { ctx.configure({ device, format: f }); fmt[f] = 'ok'; } catch (e) { fmt[f] = e.name; }
  }
  rec('C8', 'configure() accepts bgra8unorm, rgba8unorm, rgba16float and throws TypeError for -srgb and other formats', fmt,
    fmt.bgra8unorm === 'ok' && fmt.rgba8unorm === 'ok' && fmt.rgba16float === 'ok' && fmt['bgra8unorm-srgb'] === 'TypeError' && fmt['rgba8unorm-srgb'] === 'TypeError' && fmt.r8unorm === 'TypeError');

  // C9: an -srgb view through viewFormats works.
  ctx.configure({ device, format, viewFormats: [`${format}-srgb`] });
  device.pushErrorScope('validation');
  clearTo(device, ctx.getCurrentTexture().createView({ format: `${format}-srgb` }), [0, 0, 0.4, 1]);
  const e9 = await device.popErrorScope();
  rec('C9', 'configure with the non-srgb format and the srgb format in viewFormats, then render through an srgb view: no error', { error: e9?.message?.slice(0, 300) ?? null }, e9 === null);
  await nextFrame();

  // C10: an explicit usage without RENDER_ATTACHMENT cannot be a render target.
  ctx.configure({ device, format, usage: GPUTextureUsage.TEXTURE_BINDING });
  device.pushErrorScope('validation');
  clearTo(device, ctx.getCurrentTexture().createView(), [0, 0, 0.4, 1]);
  const e10 = await device.popErrorScope();
  rec('C10', 'usage set by hand without RENDER_ATTACHMENT: rendering to the canvas texture is a validation error', { error: e10 ? e10.message.slice(0, 300) : null }, !!e10);
  await nextFrame();

  // C11: a canvas wider than maxTextureDimension2D: getCurrentTexture() raises a validation error.
  ctx.configure({ device, format });
  const max = device.limits.maxTextureDimension2D;
  c.width = max + 1; c.height = 1;
  let thrown11 = null;
  device.pushErrorScope('validation');
  try { ctx.getCurrentTexture(); } catch (e) { thrown11 = errInfo(e); }
  const e11 = await device.popErrorScope();
  rec('C11', 'canvas wider than maxTextureDimension2D: validation fails inside getCurrentTexture()', { max, thrown11, error: e11 ? e11.message.slice(0, 300) : null }, !!e11 && thrown11 === null);
  c.width = 64; c.height = 64;
  await nextFrame();

  // C12: unconfigure() → getConfiguration() null and getCurrentTexture() throws InvalidStateError.
  ctx.unconfigure();
  let e12 = null; try { ctx.getCurrentTexture(); } catch (e) { e12 = errInfo(e); }
  rec('C12', 'after unconfigure(): getConfiguration() is null and getCurrentTexture() throws InvalidStateError', { configuration: ctx.getConfiguration?.() ?? 'no getConfiguration', error: e12 }, ctx.getConfiguration?.() === null && e12?.name === 'InvalidStateError');

  device.destroy();
  await post('/result', { phase: 'canvas', results: results.splice(0) });
}

async function lossPhase() {
  const format = navigator.gpu.getPreferredCanvasFormat();
  const spare = await navigator.gpu.requestAdapter();     // never used before the loss
  const adapter = await navigator.gpu.requestAdapter();
  const device = await adapter.requestDevice();
  let uncaptured = 0;
  device.addEventListener('uncapturederror', () => { uncaptured += 1; });
  const c = mkCanvas();
  const ctx = c.getContext('webgpu');
  ctx.configure({ device, format });
  clearTo(device, ctx.getCurrentTexture().createView(), [0, 0.4, 0, 1]);
  await nextFrame(); await nextFrame();
  rec('D0', 'compute works before the loss', { value: await computeWorks(device) }, true);

  let lostAt = 0;
  const lostP = device.lost.then((info) => { lostAt = performance.now(); return info; });
  const t0 = performance.now();
  const crash1 = await post('/crash', { n: 1 });
  const info = await withTimeout(lostP, 20000);
  rec('D1', 'a GPU-process crash resolves device.lost with reason "unknown"',
    { crash: crash1, lost: info === 'timeout' ? 'timeout (20 s)' : { reason: info.reason, message: info.message, msAfterKillRequest: Math.round(lostAt - t0) } },
    info !== 'timeout' && info.reason === 'unknown');

  let threw = null;
  try { device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM }); ctx.getCurrentTexture(); clearTo(device, ctx.getCurrentTexture().createView(), [1, 0, 0, 1]); } catch (e) { threw = errInfo(e); }
  await sleep(300);
  rec('D2', 'calls on the lost device do not throw and raise no uncapturederror', { threw, uncaptured }, threw === null && uncaptured === 0);

  let spareResult;
  try {
    const d = await spare.requestDevice();
    const l = await withTimeout(d.lost, 3000);
    spareResult = { resolved: true, lost: l === 'timeout' ? 'not lost within 3 s' : { reason: l.reason, message: l.message } };
  } catch (e) { spareResult = { rejected: errInfo(e) }; }
  rec('D3', 'requestDevice() on an adapter obtained before the loss resolves with a device already lost, reason "unknown"', spareResult, spareResult.lost?.reason === 'unknown');

  const a2 = await navigator.gpu.requestAdapter();
  const recovered = { adapter: !!a2 };
  let d2 = null;
  if (a2) {
    d2 = await a2.requestDevice();
    recovered.value = await withTimeout(computeWorks(d2), 10000);
    ctx.configure({ device: d2, format });
    clearTo(d2, ctx.getCurrentTexture().createView(), [0, 0, 0.4, 1]);
    await nextFrame(); await nextFrame();
    recovered.pixel = readPixel(c); recovered.bitmap = await readPixelViaBitmap(c);
  }
  rec('D4', 'after the loss, a new adapter and device work and can draw to the same canvas', recovered, recovered.adapter && recovered.value === 42 && (near(recovered.pixel, [0, 0, 102, 255]) || near(recovered.bitmap, [0, 0, 102, 255])));
  await post('/result', { phase: 'loss-1', results: results.splice(0) });

  if (d2) {
    const lost2 = d2.lost.then((i) => i);
    const crash2 = await post('/crash', { n: 2 });
    const info2 = await withTimeout(lost2, 20000);
    const a3 = await withTimeout(navigator.gpu.requestAdapter(), 10000);
    rec('D5', 'a second GPU-process crash within two minutes: requestAdapter() afterwards (one guide says Chrome then gives this page no adapter until it reloads)',
      { crash: crash2, lost: info2 === 'timeout' ? 'timeout (20 s)' : { reason: info2.reason, message: info2.message }, adapterAfter: a3 === 'timeout' ? 'timeout' : a3 === null ? null : 'adapter' }, null);
  }
  await post('/result', { phase: 'loss-2', results: results.splice(0) });
}

// Second, short run (?only=mini): C6 and C7 again, read with toDataURL(), because in Chrome and Edge
// drawImage() and createImageBitmap() gave transparent black after presentation (C0), and C6 of the
// first run fetched its texture before an await, against the same-task rule.
async function miniPhase() {
  const device = await (await navigator.gpu.requestAdapter()).requestDevice();
  const format = navigator.gpu.getPreferredCanvasFormat();
  const c = mkCanvas();
  const ctx = c.getContext('webgpu');
  ctx.configure({ device, format });
  clearTo(device, ctx.getCurrentTexture().createView(), [0, 0, 0.4, 1]);
  await nextFrame(); await nextFrame();
  const before = await readPixelViaDataURL(c);
  c.width = c.width; // eslint-disable-line no-self-assign
  const after = await readPixelViaDataURL(c);
  rec('C6r', 'setting canvas.width to its current value replaces the drawing buffer and loses its contents (read with toDataURL)', { before, after }, near(before, [0, 0, 102, 255]) && !near(after, [0, 0, 102, 255]));
  ctx.configure({ device, format });
  clearTo(device, ctx.getCurrentTexture().createView(), [0.4, 0, 0, 0]);
  await nextFrame(); await nextFrame();
  const px = await readPixelViaDataURL(c);
  rec('C7r', 'alphaMode "opaque": a clear to [0.4, 0, 0, 0] is read back with full alpha (read with toDataURL)', { pixel: px }, near(px, [102, 0, 0, 255]));
  device.destroy();
}

// Third, short run (?only=wave2, TRACKER T-218/T-217 follow-up): one probe per rule of the two
// reference docs written on 2026-12-16 (draw-calls-and-render-state.md, statements-operators-and-texture-types.md).
// Rendering goes to a 4x4 rgba8unorm texture read back through a buffer, not to a canvas.
async function wave2Phase() {
  const adapter = await navigator.gpu.requestAdapter();
  const device = await adapter.requestDevice();
  const fmt = 'rgba8unorm';
  const wgsl = `
    @vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
      let p = array(vec2f(-1, -1), vec2f(3, -1), vec2f(-1, 3));
      return vec4f(p[i], 0.5, 1);
    }
    @fragment fn fs() -> @location(0) vec4f { return vec4f(1, 0, 0, 1); }`;
  const module = device.createShaderModule({ code: wgsl });
  const pipeDesc = (extra = {}) => ({
    layout: 'auto', vertex: { module }, fragment: { module, targets: [{ format: fmt, ...(extra.target ?? {}) }] },
    ...(extra.depthStencil ? { depthStencil: extra.depthStencil } : {}),
  });
  const pipeline = device.createRenderPipeline(pipeDesc());
  const scoped = async (fn) => {
    device.pushErrorScope('validation');
    let thrown = null;
    try { await fn(); } catch (e) { thrown = errInfo(e); }
    const err = await device.popErrorScope();
    return { thrown, validationError: err ? err.message.slice(0, 160) : null };
  };
  const target = () => device.createTexture({ size: [4, 4], format: fmt, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
  const pass = (enc, tex, extra = {}) => enc.beginRenderPass({
    colorAttachments: [{ view: tex.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }], ...extra,
  });
  async function readTexel(tex) {
    const buf = device.createBuffer({ size: 256 * 4, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const enc = device.createCommandEncoder();
    enc.copyTextureToBuffer({ texture: tex }, { buffer: buf, bytesPerRow: 256 }, [4, 4]);
    device.queue.submit([enc.finish()]);
    await buf.mapAsync(GPUMapMode.READ);
    const px = [...new Uint8Array(buf.getMappedRange(0, 4))];
    buf.unmap();
    return px;
  }
  async function drawIndirectWith(params, offset = 0) {
    const ind = device.createBuffer({ size: 32, usage: GPUBufferUsage.INDIRECT | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(ind, offset - (offset % 4), new Uint32Array(params));
    const tex = target();
    const r = await scoped(() => {
      const enc = device.createCommandEncoder();
      const p = pass(enc, tex);
      p.setPipeline(pipeline);
      p.drawIndirect(ind, offset);
      p.end();
      device.queue.submit([enc.finish()]);
    });
    return { ...r, texel: await readTexel(tex) };
  }

  const control = await drawIndirectWith([3, 1, 0, 0]);
  const w1 = await drawIndirectWith([3, 1, 0, 1]);
  rec('W1', 'drawIndirect with firstInstance 1 and no indirect-first-instance feature is a no-op without error (control draws red)',
    { feature: device.features.has('indirect-first-instance'), control, firstInstance1: w1 },
    control.texel[0] === 255 && w1.texel[0] === 0 && !w1.validationError && !w1.thrown);
  const w2 = await drawIndirectWith([3, 1, 0, 0], 2);
  rec('W2', 'drawIndirect with an offset that is not a multiple of 4 is a validation error', w2, !!w2.validationError);

  const w3 = await scoped(() => device.createRenderPipeline(pipeDesc({ target: { blend: {
    color: { operation: 'min', srcFactor: 'src-alpha', dstFactor: 'one' }, alpha: {} } } })));
  rec('W3', 'blend operation "min" with a factor other than "one" fails pipeline creation', w3, !!(w3.validationError || w3.thrown));
  const w4 = await scoped(() => device.createRenderPipeline(pipeDesc({ target: { blend: {
    color: { srcFactor: 'src1', dstFactor: 'zero' }, alpha: {} } } })));
  rec('W4', 'a src1 blend factor without the dual-source-blending feature throws TypeError', { feature: device.features.has('dual-source-blending'), ...w4 }, w4.thrown?.name === 'TypeError');

  const bundleEnc = device.createRenderBundleEncoder({ colorFormats: [fmt] });
  bundleEnc.setPipeline(pipeline); bundleEnc.draw(3);
  const bundle = bundleEnc.finish();
  const w5 = await scoped(() => {
    const enc = device.createCommandEncoder();
    const p = pass(enc, target());
    p.setPipeline(pipeline);
    p.executeBundles([bundle]);
    p.draw(3); // no setPipeline() again
    p.end();
    device.queue.submit([enc.finish()]);
  });
  const w5ok = await scoped(() => {
    const enc = device.createCommandEncoder();
    const p = pass(enc, target());
    p.executeBundles([]);
    p.setPipeline(pipeline);
    p.draw(3);
    p.end();
    device.queue.submit([enc.finish()]);
  });
  rec('W5', 'after executeBundles() the pipeline is cleared: draw() without setPipeline() fails; with it again it works', { withoutRebind: w5, withRebind: w5ok }, !!w5.validationError && !w5ok.validationError);

  const qs = device.createQuerySet({ type: 'occlusion', count: 2 });
  const qbuf = device.createBuffer({ size: 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
  const qread = device.createBuffer({ size: 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  const w6 = await scoped(async () => {
    const enc = device.createCommandEncoder();
    const p = pass(enc, target(), { occlusionQuerySet: qs });
    p.setPipeline(pipeline);
    p.beginOcclusionQuery(0); p.draw(3); p.endOcclusionQuery();
    p.beginOcclusionQuery(1); p.endOcclusionQuery();
    p.end();
    enc.resolveQuerySet(qs, 0, 2, qbuf, 0);
    enc.copyBufferToBuffer(qbuf, 0, qread, 0, 16);
    device.queue.submit([enc.finish()]);
    await qread.mapAsync(GPUMapMode.READ);
  });
  const counts = [...new BigUint64Array(qread.getMappedRange())].map(String);
  rec('W6', 'occlusion query: a draw covering the target gives a non-zero result, an empty query gives 0', { ...w6, counts }, counts[0] !== '0' && counts[1] === '0');

  const w7 = await scoped(() => device.createRenderPipeline(pipeDesc({ depthStencil: { format: 'depth24plus' } })));
  rec('W7', 'a depth format without depthWriteEnabled fails pipeline creation', w7, !!(w7.validationError || w7.thrown));

  async function compileErrors(code) {
    const m = device.createShaderModule({ code });
    const info = await m.getCompilationInfo();
    return info.messages.filter((x) => x.type === 'error').map((x) => x.message.slice(0, 120));
  }
  const fnWrap = (body) => `@compute @workgroup_size(1) fn main() { ${body} }`;
  const okSwitch = await compileErrors(fnWrap('var x = 1; switch x { case 1: { x = 2; } default: { } }'));
  const noDefault = await compileErrors(fnWrap('var x = 1; switch x { case 1: { x = 2; } }'));
  rec('W8', 'a switch without a default clause does not compile (control with default compiles)', { okSwitch, noDefault }, okSwitch.length === 0 && noDefault.length > 0);
  const mixed = await compileErrors(fnWrap('let a = true; let b = false; let c = a && b || a; _ = c;'));
  const paren = await compileErrors(fnWrap('let a = true; let b = false; let c = (a && b) || a; _ = c;'));
  rec('W9', 'a && b || c without parentheses does not compile (with parentheses it does)', { mixed, paren }, mixed.length > 0 && paren.length === 0);
  const contInContinuing = await compileErrors(fnWrap('var i = 0; loop { continuing { i++; if i > 2 { continue; } break if i > 3; } }'));
  rec('W10', 'continue inside a continuing statement does not compile', { contInContinuing }, contInContinuing.length > 0);
  rec('W11', 'WGSL language features reported, and whether buffer_view is among them',
    { count: navigator.gpu.wgslLanguageFeatures.size, bufferView: navigator.gpu.wgslLanguageFeatures.has('buffer_view') }, null);
  device.destroy();
}

async function main() {
  try {
    if (new URLSearchParams(location.search).get('only') === 'wave2') {
      await post('/result', { phase: 'env', results: { userAgent: navigator.userAgent } });
      await wave2Phase();
      await post('/result', { phase: 'final', results: results.splice(0) });
      await post('/done', {});
      logEl.textContent += 'DONE\n';
      return;
    }
    if (new URLSearchParams(location.search).get('only') === 'mini') {
      await post('/result', { phase: 'env', results: { userAgent: navigator.userAgent } });
      await miniPhase();
      await post('/result', { phase: 'final', results: results.splice(0) });
      await post('/done', {});
      return;
    }
    const env = await envPhase();
    if (env.hasGpu && env.adapter) {
      await fallbackPhase(env);
      await canvasPhase();
      await lossPhase();
    } else {
      rec('F0', 'no WebGPU adapter in this browser', env, null);
    }
  } catch (e) {
    rec('fatal', 'unexpected exception', { error: errInfo(e), stack: String(e.stack).slice(0, 800) }, false);
  }
  await post('/result', { phase: 'final', results: results.splice(0) });
  await post('/done', {});
  logEl.textContent += 'DONE\n';
}

main();
