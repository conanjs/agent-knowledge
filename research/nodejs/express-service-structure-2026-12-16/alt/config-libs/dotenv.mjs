import dotenv from 'dotenv';
import { brokenEnv } from './broken-env.mjs';

// dotenv reads KEY=value text into an object; the same four problems, as the text of a .env file.
const text = Object.entries(brokenEnv).map(([k, v]) => `${k}=${v}`).join('\n');
const target = {};
dotenv.populate(target, dotenv.parse(text));
console.log(`loaded: ${JSON.stringify(target)}`);
console.log('problems reported: 0');
