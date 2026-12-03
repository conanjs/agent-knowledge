// Calls node:test run() with the options in argv[2] (a JSON object; "files" resolved
// from cwd), prints its events through the lab's line reporter, then process.exitCode.
import { run } from 'node:test';
import path from 'node:path';
import lines from './lines-reporter.mjs';

const opts = JSON.parse(process.argv[2] ?? '{}');
if (opts.files) opts.files = opts.files.map((f) => path.resolve(f));
for await (const chunk of run(opts).compose(lines)) process.stdout.write(chunk);
console.log(`process.exitCode after run: ${process.exitCode ?? 'unset'}`);
