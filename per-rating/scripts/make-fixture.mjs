// Record one finished testnet round, so the test suite can exercise the real cryptography without the network.
import { writeFileSync } from 'node:fs';
import { createTimeRound, createEventRound, closeRound, checkRound, requestKey } from '../src/rounds.mjs';
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
const round = await createTimeRound('chiado', { id: 'fixture', opensAt: Math.floor(Date.now() / 1000) + 40 });
let chk; do { await sleep(3); chk = await checkRound(round); } while (chk.pending);
const early = await requestKey(round);
let k; do { await sleep(4); k = await requestKey(round); } while (!k.open);
const ev = await createEventRound('chiado', { id: 'fixture-event' });
await sleep(8); const evEarly = await requestKey(ev); const closeTx = await closeRound(ev);
let ek; do { await sleep(4); ek = await requestKey(ev); } while (!ek.open);
writeFileSync(new URL('../test/fixture.json', import.meta.url), JSON.stringify({ time: { round, check: chk, early, key: k.key }, event: { round: ev, early: evEarly, closeTx, key: ek.key } }, null, 1));
console.log('registry check', JSON.stringify(chk), '\nearly request:', early.reason, '\nevent, before close:', evEarly.reason, '\nboth rounds opened');
