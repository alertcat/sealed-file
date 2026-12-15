// The SDK's ES module build uses require() internally and fails under Node, so Node loads the CommonJS build.
import { createRequire } from 'node:module';
const quiet = console.log;
console.log = (...a) => (String(a[0]).includes('BLST') ? undefined : quiet(...a));
export const sdk = createRequire(import.meta.url)('@shutter-network/shutter-sdk');
