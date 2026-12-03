import { dlopen, FFIType } from "bun:ffi";
import data from "./data.json" with { type: "file" };
import { readFileSync, appendFileSync } from "node:fs";

const k32 = dlopen("kernel32.dll", {
  GetConsoleWindow: { args: [], returns: FFIType.ptr },
});
const hwnd = k32.symbols.GetConsoleWindow();

const lines = [
  `version: ${Bun.version} (${Bun.revision.slice(0, 9)})`,
  `isStandaloneExecutable: ${Bun.isStandaloneExecutable}`,
  `execPath: ${process.execPath}`,
  `argv: ${JSON.stringify(process.argv)}`,
  `import.meta.url: ${import.meta.url}`,
  `embedded data path: ${data} -> ${readFileSync(data, "utf8").trim()}`,
  `embeddedFiles: ${Bun.embeddedFiles.map((b: any) => b.name).join(", ")}`,
  `cwd: ${process.cwd()}`,
  `console window: ${hwnd === null || hwnd === 0 ? "none" : "present"}`,
  `FOO from .env: ${process.env.FOO ?? "(unset)"}`,
];
const out = process.env.LAB_OUT;
if (out) appendFileSync(out, lines.join("\n") + "\n---\n");
else console.log(lines.join("\n"));
