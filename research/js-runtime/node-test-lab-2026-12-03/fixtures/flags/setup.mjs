import { appendFileSync } from 'node:fs';
export async function globalSetup() { appendFileSync(process.env.LAB_LOG, `globalSetup pid=${process.pid}\n`); }
export async function globalTeardown() { appendFileSync(process.env.LAB_LOG, `globalTeardown pid=${process.pid}\n`); }
