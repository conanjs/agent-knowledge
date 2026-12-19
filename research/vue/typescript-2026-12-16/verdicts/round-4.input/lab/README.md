# Lab files behind the doc's [^lab] citations

Copied unchanged from research/vue/lab-2026-12-16/ (the Vue lab of 2026-12-16, Node.js 24.22.1 on Windows 11 x64, run natively, not in the harness).
Versions: @vue/compiler-sfc 3.5.47, vue-tsc 3.4.2, typescript 6.0.3, vue-component-type-helpers 3.4.2.

- src/sfc-types.mjs -> out/sfc-types.txt (node src/sfc-types.mjs)
- ts/ (tsconfig.json, src/Parent.vue, Child.vue, Generic.vue, augment.ts) -> out/vue-tsc-*.txt (npx vue-tsc --noEmit -p ts/tsconfig.json)
  - vue-tsc-strictTemplates-false.txt: tsconfig as copied here ("strictTemplates": false), augment.ts as copied here (declare module 'vue')
  - vue-tsc-strictTemplates-true.txt: the same with "strictTemplates": true
  - vue-tsc-augment-without-export.txt: augment.ts without its `export {}` line
  - vue-tsc-augment-runtime-core.txt: augment.ts with declare module '@vue/runtime-core' instead of 'vue'
Each output file starts with the Node.js version, the UTC time and the command, and ends with the exit code.
