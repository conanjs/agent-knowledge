const fs = require("fs");
for (const f of ["new.bin"]) { try { fs.unlinkSync(f); } catch {} }
console.log("-- dst missing");
let t = performance.now(); await Bun.write("new.bin", Bun.file("src.bin")); console.log(`   ${(performance.now() - t).toFixed(2)} ms`);
console.log("-- dst exists");
t = performance.now(); await Bun.write("new.bin", Bun.file("src.bin")); console.log(`   ${(performance.now() - t).toFixed(2)} ms`);
console.log("-- dst missing, mode 0o600");
fs.unlinkSync("new.bin"); await Bun.write("new.bin", Bun.file("src.bin"), { mode: 0o600 });
console.log("   mode", (fs.statSync("new.bin").mode & 0o777).toString(8));
