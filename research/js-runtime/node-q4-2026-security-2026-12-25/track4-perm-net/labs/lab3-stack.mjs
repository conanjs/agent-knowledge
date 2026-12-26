import fsp from 'node:fs/promises';
try {
  await fsp.readFile('/tmp/does-not-matter');
} catch (err) {
  console.log(`node=${process.version}`);
  console.log(err.stack);
}
