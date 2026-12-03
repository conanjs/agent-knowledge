import { read } from "bun:ffi";
console.log("crashing");
read.u8(16);
