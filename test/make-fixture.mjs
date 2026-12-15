// Records one finished testnet reservation, so the tests can run the real cryptography offline.
import { writeFileSync } from 'node:fs';
import { checkReservation, requestKey, reserve } from '../src/shutter.mjs';
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
const one = async (seconds) => { const r = await reserve('chiado', Math.floor(Date.now() / 1000) + seconds); let c; do { await sleep(3); c = await checkReservation(r); } while (c.pending); return { r, c, early: await requestKey(r) }; };
const a = await one(45), b = await one(45);
for (const x of [a, b]) do { await sleep(4); x.key = (await requestKey(x.r)).key; } while (!x.key);
writeFileSync(new URL('fixture.json', import.meta.url), JSON.stringify({ a, b }, null, 1) + '\n');
console.log(JSON.stringify(a.c), '| early:', a.early.refused);
