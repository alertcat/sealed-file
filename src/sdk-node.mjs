// The SDK's ES module build calls require() internally and fails under Node, so Node loads its CommonJS build.
import { createRequire } from 'node:module';
const log = console.log;
console.log = (...a) => { if (!String(a[0]).includes('BLST')) log(...a); };
export const sdk = createRequire(import.meta.url)('@shutter-network/shutter-sdk');
