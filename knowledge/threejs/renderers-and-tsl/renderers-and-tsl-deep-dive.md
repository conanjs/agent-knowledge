---
schema: deep-dive/v1
topic: threejs/renderers-and-tsl
status: verified
applies-to: ["three r187 (npm three 0.187.0)"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: threejs/renderers-and-tsl/choosing-a-renderer.md, on: 2026-12-16 }
  - { path: threejs/renderers-and-tsl/set-up-webgpurenderer.md, on: 2026-12-16 }
  - { path: threejs/renderers-and-tsl/node-materials-and-tsl.md, on: 2026-12-16 }
  - { path: threejs/renderers-and-tsl/webgpurenderer-options-and-node-slots.md, on: 2026-12-16 }
tags: [threejs, webgpurenderer, webglrenderer, node-material, tsl, compute, wgsl, glsl]
ranked-sources: true
---

# Three.js r187 renderers, node materials, TSL and compute

## Summary

**TL;DR:** `WebGPURenderer` is the modern alternative to `WebGLRenderer`: it targets WebGPU, can fall back automatically to a WebGL 2 backend, and runs node materials whose shader logic is written in TSL (Three.js Shading Language), JavaScript that is transpiled to WGSL (WebGPU Shading Language) or GLSL (OpenGL Shading Language) depending on the available backend ✅[^manual]. Custom materials based on `ShaderMaterial`, `RawShaderMaterial` or `onBeforeCompile()` are not supported in `WebGPURenderer` and must be ported to node materials and TSL ✅[^manual].

**Use this when:** choosing between the two renderers; setting up `WebGPURenderer` (imports, `init()`, the WebGL 2 fallback); writing a node material or a TSL function; running a compute shader that feeds a render; porting `ShaderMaterial` or `onBeforeCompile()` code; reading an error such as `.render() called before the backend is initialized`.

**Depth:** the two renderers and their backends; the `three`, `three/webgpu` and `three/tsl` entry points; backend selection and asynchronous initialization in the r187 source; the `NodeMaterial` slots; TSL functions, variables, conditionals, loops, uniforms and varyings; how a node graph becomes WGSL or GLSL; compute nodes, storage buffers, dispatch sizes and readback; two r187 examples worked through; the constructor options; the renderer and node entries of the migration guide; misconceptions with what breaks.

Version note: the threejs.org docs and manual pages are living pages, read on 2026-12-16, when the wiki Migration Guide already had a `187 → 188` section ✅[^wiki-mig]; `llms.txt` pins `three@0.187.0` in its import map ✅[^llms]. Where a value matters, this doc also cites the r187-tagged source on GitHub.

## 1. Mental model

**The problem.** Three.js ships two renderers. `WebGPURenderer` is designed to be the modern alternative to the long-standing `WebGLRenderer`; its primary goal is to use WebGPU, but it is built as a universal renderer that can automatically fall back to a WebGL 2 backend when a device or browser does not support WebGPU, while `WebGLRenderer` is still maintained and the recommended choice for pure WebGL 2 applications, with no plans to add larger new features to it ✅[^manual].

**The thesis.** On `WebGPURenderer` you do not write shader strings. Materials are node materials, and TSL lets developers write shader code with JavaScript in a platform-independent manner ✅[^manual]. TSL is a node-based shader abstraction written in JavaScript, and all TSL components extend the `Node` class ✅[^wiki-tsl].

**Analogy.** TSL works like a query builder: instead of concatenating SQL strings, you call methods on objects, and a builder later prints the query for the database at hand. Here the objects are nodes, and the "database" is the GPU backend: WGSL for WebGPU, GLSL for WebGL 2. One concrete line, from the TSL wiki, sets a material's color to a texture multiplied by a detail texture: `material.colorNode = texture( colorMap ).mul( detail );` ✅[^wiki-tsl].

**How mature it is.** The manual calls `WebGPURenderer` still experimental, although its maturity has greatly improved, and says that depending on the application and scene you will encounter missing features or better performance with `WebGLRenderer` ✅[^manual]. The project's `llms.txt` guide says to use `WebGLRenderer` for maximum browser compatibility, and `WebGPURenderer` when you need custom shaders or materials in TSL, compute shaders, or advanced node-based materials ✅[^llms].

**Scope.** This doc covers the renderer choice, node materials, TSL and compute on r187. The WebGPU API itself, post-processing, the classic materials catalog, performance and the release model are in the docs listed under Related.

## 2. Concept architecture

### Renderers and backends

A backend is the layer that talks to one GPU API, much as a database driver talks to one database. In r187, `WebGPURenderer` extends a shared `Renderer` base class and imports two backends, `WebGPUBackend` and `WebGLBackend`, the latter from a `webgl-fallback` folder ✅[^src-wgpur]. `WebGLRenderer` is a separate renderer that uses WebGL 2; WebGL 1 is not supported since r163 ✅[^docs-wgl].

### Entry points

| Import | r187 `package.json` target |
|---|---|
| `three` | `./build/three.module.js` (import), `./build/three.cjs` (require) |
| `three/webgpu` | `./build/three.webgpu.js` |
| `three/tsl` | `./build/three.tsl.js` |

The three targets are the r187 `package.json` exports of package `three` version `0.187.0` ✅[^pkg]. Since r171, the migration guide says to import modules related to `WebGPURenderer` and `NodeMaterial` from `three/webgpu`, and TSL functions from `three/tsl` ✅[^wiki-mig]. In an import map, the manual recommends pointing both `three` and `three/webgpu` at `three.webgpu.js`, and `three/tsl` at `three.tsl.js` ✅[^manual].

### Node materials

`NodeMaterial` extends `Material` and is the base class for all node materials; most classic material types have a node counterpart, for example `MeshBasicNodeMaterial` for `MeshBasicMaterial` ✅[^docs-nm]. The r187 node material module exports `NodeMaterial`, `NodeMaterialInstance`, `LineBasicNodeMaterial`, `LineDashedNodeMaterial`, `Line2NodeMaterial`, the mesh materials `MeshNormalNodeMaterial`, `MeshBasicNodeMaterial`, `MeshLambertNodeMaterial`, `MeshPhongNodeMaterial`, `MeshStandardNodeMaterial`, `MeshPhysicalNodeMaterial`, `MeshSSSNodeMaterial`, `MeshToonNodeMaterial`, `MeshMatcapNodeMaterial`, and `PointsNodeMaterial`, `SpriteNodeMaterial`, `ShadowNodeMaterial`, `VolumeNodeMaterial` ✅[^src-nms].

A node material exposes **slots**: properties named `...Node` (`colorNode`, `positionNode`, `normalNode`, `outputNode` and others) that are `null` by default; setting one overwrites part of the built-in material logic with a node ✅[^docs-nm]. The slot catalog is in §5.2.

### TSL building blocks

| TSL function | Returns | Role |
|---|---|---|
| `uniform( value, type )` | `UniformNode` | a value set from JavaScript |
| `attribute( name, nodeType )` | `AttributeNode` | a geometry attribute |
| `varying( node, name )` | `VaryingNode` | a value passed from the vertex to the fragment stage |
| `texture( value, uvNode, levelNode, biasNode )` | `TextureNode` | a texture sample |
| `storage( value, type, count )`, `instancedArray( count, type )`, `attributeArray( count, type )` | `StorageBufferNode` | a storage buffer |
| `compute( node, count, workgroupSize )` | `ComputeNode` | a compute node |
| `If( ... )` / `Loop( ... )` | `StackNode` / `LoopNode` | control flow |
| `assign( targetNode, sourceNode )` / `Var( node, name )` | `AssignNode` / `VarNode` | writes and variables |

The signatures and return types in this table are the threejs.org TSL API reference's ✅[^docs-tsl]. `Fn` has no entry there; the TSL wiki documents it as `Fn( function, layout = null )`, and names `NodeBuilder` as the class that writes the shader code, with two subclasses: `WGSLNodeBuilder` for WebGPU and `GLSLNodeBuilder` for WebGL2 ✅[^wiki-tsl].

## 3. How it works

### 3.1 Choosing the backend

1. **Constructor.** If `parameters.forceWebGL` is set, the r187 constructor uses `WebGLBackend`. Otherwise it uses `WebGPUBackend` and installs a `getFallback` callback that warns `WebGPURenderer: WebGPU is not available, running under WebGL2 backend.` and returns a new `WebGLBackend` ✅[^src-wgpur].
2. **`init()`.** `init()` awaits the backend's own `init()`. If that throws and a fallback callback exists, `renderer.backend` is replaced by the fallback backend, which is then initialized; if the fallback also fails, or there is no fallback, the returned promise rejects. Once a backend is ready, `init()` creates the node manager and the other internal managers, sets `_initialized` to `true` and resolves; a second call returns the same stored promise ✅[^src-renderer].

So with `forceWebGL: true` no WebGPU attempt is made, and without it the WebGL 2 backend is used whenever the WebGPU backend fails to initialize.

### 3.2 Asynchronous initialization

The manual explains that WebGPU is initialized asynchronously ✅[^manual]. Each renderer call handles a renderer that is not yet initialized differently in r187:

| Call before init has finished | r187 behaviour |
|---|---|
| `render()` | throws `THREE.Renderer: .render() called before the backend is initialized. Use "await renderer.init();" before rendering.` |
| `setAnimationLoop( callback )` | awaits `init()` itself when the renderer is not initialized |
| `compute()` | warns `Renderer: ".compute()" called before the backend is initialized. Try using ".computeAsync()" instead.` and returns the promise of `computeAsync()` |
| `computeAsync()` | awaits `init()` when needed, then calls `compute()` |
| `renderAsync()` | warns once that it is deprecated (since r181), awaits `init()`, then calls `render()` |
| `hasFeature()` | throws `THREE.Renderer: .hasFeature() called before the backend is initialized. ...` |

The table follows the r187 `Renderer.js` code ✅[^src-renderer].

### 3.3 From a node graph to shader code

The TSL wiki describes the build in three phases: **setup** (TSL creates the code for each node's output), **analyze** (the created nodes are checked to decide, for example, whether a node needs a cache variable) and **generate** (each node returns a string of code); a node used in several places, such as `positionWorld`, is declared and computed only once ✅[^wiki-tsl].

Uniforms are values such as colors or transformations that can change without recreating the shader program; a uniform can update itself through `.onObjectUpdate()`, `.onRenderUpdate()` or `.onFrameUpdate()` (once per rendered object, per render, or per frame), or be set by hand through its `.value` property ✅[^wiki-tsl].

### 3.4 TSL functions, variables and control flow

- **`Fn`.** A classic JavaScript function only allows inline approaches; `Fn()` creates a controllable environment with a stack, where `assign` and conditionals can be used, and its parameters can come as an array (`Fn( ( [ t = time ] ) => ... )`) or as an object (`Fn( ( { timer = time } ) => ... )`) ✅[^wiki-tsl].
- **Operators are methods.** Method chaining covers operators, converters, math and some core functions, and these can be used on any node; the wiki's own oscillator is `t.add( 0.75 ).mul( Math.PI * 2 ).sin().mul( 0.5 ).add( 0.5 )` ✅[^wiki-tsl].
- **Variables and writes.** `.toVar()` (or `Var()`) turns a node into a reusable shader variable and `.toConst()` (or `Const()`) into an inline constant; `.assign()` writes a value and returns the node, with `.addAssign()` and the other compound forms ✅[^wiki-tsl].
- **Conditionals.** `If( conditional, function ).ElseIf( conditional, function ).Else( function )`, with a capital `I`, is used within `Fn()`; a ternary, `select()`, returns a value and, unlike if-else, can be used outside `Fn()` ✅[^wiki-tsl].
- **Loops.** `Loop( count, ( { i } ) => { } )` is the basic form; an object form sets `start`, `end`, `type`, `condition` and `name`, `Loop( 10, 5, ( { i, j } ) => { } )` nests, and `Loop( { start: 10 }, () => {} )` runs backwards ✅[^wiki-tsl].
- **Varyings.** `vertexStage( node )` computes a node in the vertex stage, and `varying( node, name )` also passes the interpolated value to the fragment shader; a `varying()` used only in `material.positionNode` creates no varying, because `positionNode` is already computed in the vertex stage ✅[^wiki-tsl].

### 3.5 Compute

1. **Build a compute node.** `compute( node, count, workgroupSize )` takes the TSL logic, "the compute count or dispatch size" and a workgroup size whose default is `[64]`; `computeKernel( node, workgroupSize )` creates a compute kernel node without a count; in the compute stage, `instanceIndex` is the global index of an invocation ✅[^docs-tsl].
2. **Dispatch it.** `renderer.compute( computeNodes, dispatchSize = null )` runs one compute node or an array of them; `dispatchSize` is a count, an `[x, y, z]` array, or an `IndirectStorageBufferAttribute`. It throws when given anything but `ComputeNode`s, and throws when a dispatch size is passed for a node created with `compute( count )` ✅[^src-renderer].
3. **Read back.** `renderer.getArrayBufferAsync( attribute, target, offset, count )` transfers a storage buffer attribute's data from the GPU to the CPU in the context of compute shaders, and returns a promise of the data ✅[^src-renderer].

## 4. Worked examples

### 4.1 Minimal setup

The manual's setup, with the import changed to `three/webgpu`; `setAnimationLoop()` ensures the renderer is initialized when the first frame renders, and with a `window.requestAnimationFrame()` loop, or when the renderer is used in the init routine, the manual adds `await renderer.init();` ✅[^manual].

```js
import * as THREE from 'three/webgpu';

const renderer = new THREE.WebGPURenderer( { antialias: true } );
renderer.setPixelRatio( window.devicePixelRatio );
renderer.setSize( window.innerWidth, window.innerHeight );
renderer.setAnimationLoop( render );
document.body.appendChild( renderer.domElement );
```

To force WebGL 2, for testing or to exclude WebGPU, the manual passes `{ antialias: true, forceWebGL: true }` ✅[^manual].

### 4.2 A displaced, lit surface (`webgpu_tsl_raging_sea`, r187)

Input: a `PlaneGeometry( 2, 2, 256, 256 )` and a `MeshStandardNodeMaterial( { color: '#271442', roughness: 0.15 } )`. A TSL `Fn` takes its input as an array, builds an elevation with `.toVar()`, runs a `Loop` from `float( 1 )` to `smallWavesIterations.add( 1 )` that subtracts each noise wave with `subAssign`, and returns the elevation; it is called with `positionLocal` and the displaced position is assigned to `material.positionNode` ✅[^ex-sea].

```js
const wavesElevation = Fn( ( [ position ] ) => {
	const elevation = mul( /* two sines of position and time */ ).toVar();
	Loop( { start: float( 1 ), end: smallWavesIterations.add( 1 ) }, ( { i } ) => {
		/* wave = noise of position.xz and time, divided by i */
		elevation.subAssign( wave );
	} );
	return elevation;
} );

const elevation = wavesElevation( positionLocal );
material.positionNode = positionLocal.add( vec3( 0, elevation, 0 ) );
```

Normals are rebuilt from two shifted samples with a cross product and assigned as `material.normalNode = transformNormalToView( normal )`, and `material.emissiveNode` gets `emissiveColor.mul( elevation.remap( emissiveHigh, emissiveLow ).pow( emissivePower ) )`, a uniform color multiplied by the remapped elevation raised to `emissivePower`; this example sets `setAnimationLoop( animate )` in a non-async `init()` and never calls `await renderer.init()` ✅[^ex-sea].

### 4.3 A compute simulation feeding a render (`webgpu_compute_particles`, r187)

Input: `particleCount = 200000`, the uniforms `gravity = -0.00098`, `bounce = 0.8`, `friction = 0.99`, `size = 0.12`, and three storage buffers, `instancedArray( particleCount, 'vec3' )` each, for positions, velocities and colors ✅[^ex-particles].

```js
const computeUpdate = Fn( () => {
	const position = positions.element( instanceIndex );
	const velocity = velocities.element( instanceIndex );
	velocity.addAssign( vec3( 0.00, gravity, 0.00 ) );
	position.addAssign( velocity );
	velocity.mulAssign( friction );
	If( position.y.lessThan( 0 ), () => {
		position.y = 0;
		velocity.y = velocity.y.negate().mul( bounce );
		/* floor friction on x and z */
	} );
} );
computeParticles = computeUpdate().compute( particleCount ).setName( 'Update Particles' );
```

The update kernel adds gravity to the velocity and the velocity to the position, then bounces particles below `y = 0` with a TSL `If`; the render reads the same buffers, as a `SpriteNodeMaterial` sets `colorNode = uv().mul( colors.element( instanceIndex ) )` and `positionNode = positions.toAttribute()`, and a single `Sprite` gets `count = particleCount`. The setup calls `setAnimationLoop( animate )`, then `await renderer.init()`, then `renderer.compute( computeInit )`; each frame `animate()` runs `renderer.compute( computeParticles )` and then `renderer.render( scene, camera )` ✅[^ex-particles].

### 4.4 Dispatch arithmetic

The TSL reference runs 12 compute threads with a workgroup size of 4, `compute( 12, [ 4 ] )`, which writes `invocationLocalIndex` as `[ 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3 ]` and `workgroupId.x` as `[ 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2 ]`; for 512 invocations, `compute( 512, [ 128 ] )` gives `numWorkgroups.x = 4`, and `compute( 512 )` with the default size of 64 gives `numWorkgroups.x = 8` ✅[^docs-tsl]. That is 512 / 128 and 512 / 64.

## 5. Reference & invariants

### 5.1 `WebGPURenderer` options (r187)

| Option | Default | Meaning |
|---|---|---|
| `logarithmicDepthBuffer` | `false` | ignored when a reversed depth buffer is in use |
| `reversedDepthBuffer` | `false` | reversed depth buffer |
| `alpha` | `true` | the default framebuffer is transparent |
| `depth` | `true` | depth buffer on the default framebuffer |
| `stencil` | `false` | stencil buffer on the default framebuffer |
| `antialias` | `false` | MSAA (multisample anti-aliasing) |
| `samples` | `0` | with `antialias: true`, 4 samples are used unless another non-zero integer is set |
| `forceWebGL` | `false` | `true`: a WebGL 2 backend whether or not WebGPU is supported |
| `multiview` | `false` | multiview during WebXR rendering if supported |
| `outputType` | `undefined` | canvas output texture type; the device's preferred format by default |
| `outputBufferType` | `HalfFloatType` | `UnsignedByteType` saves memory and bandwidth at lower quality |

The table is the r187 `WebGPURenderer` options documentation ✅[^src-wgpur]. On `WebGLRenderer`, `alpha` defaults to `false` and controls the default clear alpha, and `antialias` also defaults to `false` ✅[^docs-wgl].

### 5.2 `NodeMaterial` slots

The "modify instead" node reads the inferred value, so you can change it rather than replace it.

| Slot | Type | Replaces the value inferred from | Modify instead with |
|---|---|---|---|
| `colorNode` | `Node.<vec3>` | `color` and `map` | `materialColor` |
| `opacityNode` | `Node.<float>` | `opacity` and `alphaMap` | `materialOpacity` |
| `normalNode` | `Node.<vec3>` | `normalMap`/`normalScale` or `bumpMap`/`bumpScale` | `materialNormal` |
| `positionNode` | `Node.<vec3>` | local vertex positions from attributes, morphing, skinning, instancing or batching | `positionLocal` |
| `alphaTestNode` | `Node.<float>` | `alphaTest` | `materialAlphaTest` |
| `outputNode` | `Node.<vec4>` | only the final output color; diffuse color and lighting still run | — |
| `fragmentNode` / `vertexNode` | `Node.<vec4>` | the whole built-in logic of the fragment / vertex stage | — |
| `maskNode` | `Node.<bool>` | discards the fragment when `false` | — |

The table is the `NodeMaterial` API reference's, where every one of these slots defaults to `null` ✅[^docs-nm]. Other slots on `NodeMaterial` include `aoNode`, `backdropNode`, `backdropAlphaNode`, `castShadowNode`, `depthNode`, `envNode`, `geometryNode`, `lightsNode`, `mrtNode` and `receivedShadowNode` ✅[^docs-nm]. `MeshStandardNodeMaterial`, the node version of `MeshStandardMaterial`, adds `emissiveNode` (`Node.<vec3>`), `metalnessNode` and `roughnessNode` (`Node.<float>`), and sets `lights` to `true` ✅[^docs-msnm].

### 5.3 Rules

- Custom materials based on `ShaderMaterial` or `RawShaderMaterial`, and built-in materials changed through `onBeforeCompile()`, are not supported in `WebGPURenderer`; that part of an application **must** be ported to node materials and TSL ✅[^manual].
- `render()` can only be called once the renderer is initialized: inside a loop set with `setAnimationLoop()` that is guaranteed, and for all other uses, such as on-demand rendering, you **must** call `init()` before rendering ✅[^src-renderer].
- A dispatch size **cannot** be passed to `renderer.compute()` for nodes created with `compute( count )`; use `computeKernel()` instead ✅[^src-renderer].
- `getArrayBufferAsync()` throws when its byte `offset`, or a positive byte `count`, is not a multiple of 4 ✅[^src-renderer].
- TSL `If` / `ElseIf` / `Else` are used within `Fn()` ✅[^wiki-tsl].
- r187 migration entries: TSL always treats struct storage buffers as arrays, so `storage.get( 'member' )` on `storage( buffer, StructType )` becomes `storage.element( 0 ).get( 'member' )`; a custom light is registered with `CustomLight.registerNode( CustomLightNode )` instead of `renderer.library.addLight( CustomLightNode, CustomLight )`; and TSL operands and math-function parameters are now implicitly coerced to broader common types ✅[^wiki-mig].

## 6. Trade-offs, pitfalls & misconceptions

### Features on one renderer only

- `EffectComposer` and its passes are not supported by `WebGPURenderer`, whose post-processing is written in TSL as a node composition; new effects such as SSGI, SSS and a better depth of field exist only for the new renderer ✅[^manual].
- The `minDepth` and `maxDepth` parameters of `setViewport()` are documented as WebGPU only ✅[^src-renderer].
- Since r183, `WebGLCubeRenderTarget` cannot be used with `WebGPURenderer`; use `CubeRenderTarget` ✅[^wiki-mig].

### Misconception: `ShaderMaterial`, `RawShaderMaterial` and `onBeforeCompile()` carry over to `WebGPURenderer`

**False.** The manual states they are not supported in `WebGPURenderer` (§5.3). A 2023 issue reports that `onBeforeCompile` does not run with `WebGPURenderer`, so troika text, which changes `MeshBasicMaterial` shaders in `onBeforeCompile`, did not render correctly; a collaborator (Mugen87) replied that there is no support for `ShaderMaterial` and `RawShaderMaterial`, so three-bmfont, whose shaders used `RawShaderMaterial`, will not work with `WebGPURenderer` until its authors update it ✅[^issue-26719]. Another collaborator added that WebGPU uses WGSL rather than GLSL, so such GLSL code will not work with `WebGPURenderer`, and that, to their knowledge, there is no plan to transpile GLSL to WGSL ✅[^issue-26719]. **Harm:** the `onBeforeCompile` changes do not run and the object renders wrongly, and code built on `RawShaderMaterial`, such as three-bmfont, does not work until it is ported. **Instead:** port the shader to a node material and TSL; slots can override parts of the shader or the whole vertex and fragment flow, which a contributor called more reliable than `onBeforeCompile()`, since that depends on the built-in shader code staying the same across releases ✅[^issue-26719].

### Misconception: the WebGL 2 fallback is `WebGLRenderer`, so GLSL hooks work there

**False.** The fallback is a `WebGLBackend` inside `WebGPURenderer`: the r187 `getFallback` callback returns `new WebGLBackend( parameters )` (§3.1). The issue reporter believed `WebGPURenderer` "falls back to WebGLRenderer internally" and so should accept `onBeforeCompile`; a collaborator (Mugen87) answered that the built-in `MeshBasicMaterial` shader is not used or converted, and that with node materials and TSL you do not have to worry about which native backend is used ✅[^issue-26719]. **Harm:** the same as above: the GLSL-based code does not run, whichever backend is active. **Instead:** write node materials and TSL, which do not depend on the backend.

### Misconception: `render()` can be called right after `new WebGPURenderer()`

**False.** In r187, `render()` before initialization throws an `Error` that tells you to `await renderer.init()` ✅[^src-renderer]. **Harm:** the first frame of an on-demand or `requestAnimationFrame` app throws instead of drawing. **Instead:** drive rendering with `setAnimationLoop()`, or `await renderer.init()` first (§5.3).

Two related source details: `compute()` before init does not throw but warns and defers to `computeAsync()` (§3.2), and the `hasFeature()` doc comment says it "always returns `false`" before initialization while its code throws an `Error` ✅[^src-renderer]; the code is what runs.

### Misconception: importing from both `three` and `three/webgpu` is harmless

**False.** In r187, `three` resolves to `three.module.js` and `three/webgpu` to `three.webgpu.js`, two different builds ✅[^pkg]. A 2024 forum thread reports that when one library imports from `three` and another from `three/webgpu` or `three/tsl`, the warning "Multiple instances of Three.js being imported" may appear and a bundled app ends up with duplicate Three.js libraries, possibly without the user noticing ✅[^forum-imports]. The user sunag replied there: for `WebGPURenderer` only use `three.webgpu.js` and never import both together, because many classes such as `PMREMGenerator` were modified and things will probably break at some point otherwise ✅[^forum-imports]. **Harm:** a duplicated library in the bundle, the warning, and breakage in modified classes. **Instead:** import from `three/webgpu` and `three/tsl` only, and in an import map point `three` at `three.webgpu.js`, as the manual recommends (§2).

The same 2024 thread shows `./tsl` mapped to `./build/three.webgpu.js` in the `package.json` of that time ✅[^forum-imports]; in r187 it maps to `./build/three.tsl.js` (§2), so that mapping is outdated.

### Misconception: a JavaScript `if` inside `Fn` branches per pixel

**False.** A forum answer shows that a JavaScript `if` inside `Fn` runs while the shader is built: only the taken branch ends up in the generated code, whereas TSL `If( ... ).Else( ... )` produces both branches as a real if/else in the shader ✅[^forum-fn]. **Harm:** a condition that should vary per pixel or per invocation is fixed to whatever the JavaScript value was when the shader was built. **Instead:** use TSL `If` or `select()` for conditions on node values; a JavaScript `if` only chooses which shader code to build.

### Misconception: TSL `If` and `discard` work outside `Fn`

**False.** Calling TSL `If` outside `Fn()` fails with `Uncaught TypeError: Cannot read properties of null (reading 'If')`, because `If` calls `currentStack.If()`; and a chained `.discard()` outside `Fn()` gives no error and silently does nothing ✅[^forum-fn]. **Harm:** a crash while the shader is built, or a discard that never happens with no warning. **Instead:** wrap statements in `Fn()`; outside it, use `select()` (§3.4).

### Outdated or conflicting statements

- **`computeAsync()` deprecated?** The r181 migration entry lists `renderAsync()`, `computerAsync()` (sic, meaning `computeAsync()`), `clearAsync()`, `initTextureAsync()` and `hasFeatureAsync()` as deprecated ✅[^wiki-mig]. In the r187 source, `computeAsync()` carries no deprecation marker while `renderAsync()` warns that it is deprecated, and the doc comment of `computeAsync()` says its promise resolves "when the compute has finished" although its code only awaits `init()` and then calls `compute()` ✅[^src-renderer]. The r187 source governs.
- **Is `await renderer.init()` always needed?** `llms.txt` shows `await renderer.init()` right after the constructor with no condition ✅[^llms]. The r187 source makes it required only outside `setAnimationLoop()` (§5.3), and the r187 raging-sea example omits it (§4.2): the call is harmless but not required with `setAnimationLoop()`.
- **When the fallback happens.** The API docs say the renderer falls back to WebGL 2 when the browser does not support WebGPU ✅[^docs-wgpu]; the r187 source falls back whenever the WebGPU backend's `init()` throws (§3.1).
- **TSL wiki versus API docs.** r187 was released on 30 October ✅[^rel-r187]. The TSL wiki, last edited on 24 June 2026, types `colorNode` as `vec4` and names the first parameter of `instancedArray()` `array` and of `storage()` `attribute` ✅[^wiki-tsl]. It predates r187, so where it disagrees with the API reference, the reference governs: the reference types `colorNode` as `Node.<vec3>` (§5.2) and names those parameters `count` and `value` (§2).
- **Example text.** The `webgpu_compute_particles` page's info text says "500k Particles", but its code sets `particleCount = 200000` ✅[^ex-particles].

### Other migration pitfalls (renderer and nodes)

- r186: `PCFSoftShadowMap` was removed from `WebGPURenderer`; `PCFShadowMap` is now soft as well ✅[^wiki-mig]. The r187 renderer source checks for it, warns `WebGPURenderer: PCFSoftShadowMap has been removed. Using PCFShadowMap instead.` and switches the type to `PCFShadowMap` ✅[^src-renderer].
- r185: `WebGPURenderer` changed how premultiplied alpha is implemented, and blending issues after the upgrade are fixed with an opaque `Scene.background` or clear color; and `positionLocal` used in `material.positionNode` does not update internal vertex transformations such as `SkinnedMesh`, so use `positionGeometry` for the pre-transformed vertices ✅[^wiki-mig].
- `waitForGPU()` has been removed: in r187 calling it logs an error saying so and pointing to issue #32012 ✅[^src-renderer].
- When updating an old project, the migration guide recommends upgrading in increments of 10 releases, because deprecation warnings last for 10 releases ✅[^wiki-mig].

## References

- [WebGPURenderer (manual)](https://threejs.org/manual/pages/webgpurenderer.html) — three.js authors, living. Rank 1. Backs: Summary, §1, §2 entry points, §3.2, §4.1, §5.3, §6. [^manual]
- [TSL (API reference)](https://threejs.org/docs/pages/TSL.html) — three.js authors, living. Rank 1. Backs: §2 building blocks, §3.5, §4.4. [^docs-tsl]
- [NodeMaterial (API reference)](https://threejs.org/docs/pages/NodeMaterial.html) — three.js authors, living. Rank 1. Backs: §2 node materials, §5.2. [^docs-nm]
- [MeshStandardNodeMaterial (API reference)](https://threejs.org/docs/pages/MeshStandardNodeMaterial.html) — three.js authors, living. Rank 1. Backs: §5.2. [^docs-msnm]
- [WebGPURenderer (API reference)](https://threejs.org/docs/pages/WebGPURenderer.html) — three.js authors, living. Rank 1. Backs: §6 fallback wording. [^docs-wgpu]
- [WebGLRenderer (API reference)](https://threejs.org/docs/pages/WebGLRenderer.html) — three.js authors, living. Rank 1. Backs: §2, §5.1. [^docs-wgl]
- [Three.js Shading Language (wiki)](https://github.com/mrdoob/three.js/wiki/Three.js-Shading-Language) — three.js authors, living (last edited 2026-06-24). Rank 1. Backs: §1, §2, §3.3, §3.4, §5.3, §6. [^wiki-tsl]
- [Migration Guide (wiki)](https://github.com/mrdoob/three.js/wiki/Migration-Guide) — three.js authors, living. Rank 1. Backs: version note, §2 entry points, §5.3, §6. [^wiki-mig]
- [src/renderers/common/Renderer.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/common/Renderer.js) — three.js authors, 2026. Rank 1. Backs: §3.1, §3.2, §3.5, §5.3, §6. [^src-renderer]
- [src/renderers/webgpu/WebGPURenderer.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/renderers/webgpu/WebGPURenderer.js) — three.js authors, 2026. Rank 1. Backs: §2, §3.1, §5.1. [^src-wgpur]
- [src/materials/nodes/NodeMaterials.js at r187](https://github.com/mrdoob/three.js/blob/r187/src/materials/nodes/NodeMaterials.js) — three.js authors, 2026. Rank 1. Backs: §2 node material classes. [^src-nms]
- [package.json at r187](https://github.com/mrdoob/three.js/blob/r187/package.json) — three.js authors, 2026. Rank 1. Backs: §2 entry points, §6 imports. [^pkg]
- [examples/webgpu_compute_particles.html at r187](https://github.com/mrdoob/three.js/blob/r187/examples/webgpu_compute_particles.html) — three.js authors, 2026. Rank 1. Backs: §4.3, §6. [^ex-particles]
- [examples/webgpu_tsl_raging_sea.html at r187](https://github.com/mrdoob/three.js/blob/r187/examples/webgpu_tsl_raging_sea.html) — three.js authors, 2026. Rank 1. Backs: §4.2. [^ex-sea]
- [Release r187](https://github.com/mrdoob/three.js/releases/tag/r187) — three.js authors, 2026. Rank 1. Backs: §6 release date. [^rel-r187]
- [three.js llms.txt](https://threejs.org/docs/llms.txt) — three.js authors, living. Rank 1. Backs: §1 renderer choice, §6. [^llms]
- [Custom shader support for WebGPURenderer (issue #26719)](https://github.com/mrdoob/three.js/issues/26719) — issue thread with three.js collaborators, 2023. Rank 6. Backs: §6 misconceptions. [^issue-26719]
- [`import from 'three/tsl'`, WARNING: Multiple instances of Three.js being imported](https://discourse.threejs.org/t/import-from-three-tsl-warning-multiple-instances-of-three-js-being-imported/70303) — three.js forum, 2024. Rank 6. Backs: §6 imports. [^forum-imports]
- [What's the purpose of `Fn()` in TSL?](https://discourse.threejs.org/t/whats-the-purpose-of-fn-in-tsl/88894) — three.js forum, 2025. Rank 6. Backs: §6 `Fn` and `If`. [^forum-fn]

## Related

- `knowledge/webgpu/` — the WebGPU API that `WebGPURenderer` runs on (created on a separate branch).
- `knowledge/threejs/geometry-and-materials/` — the classic materials that the node materials mirror.
- `knowledge/threejs/post-processing/` — node-based post-processing on `WebGPURenderer`.
- `knowledge/threejs/performance/` and `knowledge/performance/` — performance tuning and measurement.
- `knowledge/threejs/releases-and-ecosystem/` — the release and migration model.
- `knowledge/floating-point/ieee-754-deep-dive.md` — float precision behind `HalfFloatType` buffers and depth.
