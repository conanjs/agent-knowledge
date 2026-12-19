// Load the tensorflowjs_converter output with @tensorflow/tfjs in Node.js (pure JavaScript, no tfjs-node)
// and predict the input [1, 2]:   node tfjs_load.mjs <web_model_dir>
// tf.io.fromMemory is used because the pure-JavaScript package has no file:// loader.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
const require = createRequire(join(process.cwd(), "package.json"));
const tf = require("@tensorflow/tfjs");

const dir = process.argv[2];
console.log("[g68] files:", readdirSync(dir).sort().join(", "));
const json = JSON.parse(readFileSync(join(dir, "model.json"), "utf8"));
console.log("[g68] model.json keys:", Object.keys(json).join(", "), "| format:", json.format,
  "| generatedBy:", json.generatedBy, "| convertedBy:", json.convertedBy);
const shards = json.weightsManifest.flatMap((g) => g.paths).map((p) => readFileSync(join(dir, p)));
const weightData = Buffer.concat(shards);
const artifacts = {
  ...json,
  weightSpecs: json.weightsManifest.flatMap((g) => g.weights),
  weightData: weightData.buffer.slice(weightData.byteOffset, weightData.byteOffset + weightData.byteLength),
};
const model = await tf.loadGraphModel(tf.io.fromMemory(artifacts));
console.log("[g68] tfjs", tf.version.tfjs, "| backend:", tf.getBackend(), "| loaded class:", model.constructor.name,
  "| instanceof tf.GraphModel:", model instanceof tf.GraphModel);
console.log("[g68] inputs:", JSON.stringify(model.inputs.map((i) => [i.name, i.shape, i.dtype])),
  "| outputs:", JSON.stringify(model.outputs.map((o) => [o.name, o.shape, o.dtype])));
const y = model.predict(tf.tensor2d([[1, 2]], [1, 2], "float32"));
console.log("[g68] predict [[1, 2]] ->", JSON.stringify(await y.array()));
