#!/usr/bin/env node
// node cli.mjs seal  <file> --opens 2030-01-31T12:00Z --label "public title" [--network chiado]
// node cli.mjs check <sealed file>
// node cli.mjs open  <sealed file> [--backup <backup key file>]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { NETWORKS, checkReservation, refusal, requestKey, reserve } from './src/shutter.mjs';
import { open, seal, sha256 } from './src/sealed-file.mjs';
import { sdk } from './src/sdk-node.mjs';

const [cmd, file, ...rest] = process.argv.slice(2);
const opt = Object.fromEntries(rest.flatMap((a, i) => (a.startsWith('--') ? [[a.slice(2), rest[i + 1]]] : [])));
const json = (p) => JSON.parse(readFileSync(p, 'utf8'));
const write = (p, d) => { if (existsSync(p)) throw new Error(p + ' already exists'); writeFileSync(p, d); };
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
const holders = (c) => `${c.needed} of Shutter's ${c.holders} key holders are needed to open it`;
try {
  if (cmd === 'seal' && file && opt.opens) {
    const opensAt = Math.floor(Date.parse(opt.opens) / 1000), network = opt.network || 'gnosis';
    if (!NETWORKS[network]) throw new Error('--network is gnosis or chiado');
    if (!(opensAt > Date.now() / 1000 + 30)) throw new Error('--opens needs a future time with a time zone, for example 2030-01-31T12:00Z');
    const bytes = new Uint8Array(readFileSync(file)), r = await reserve(network, opensAt);
    let c; for (let i = 0; i < 40; i++) { await sleep(3); c = await checkReservation(r); if (!c.pending) break; }
    if (!c.ok) throw new Error('not sealed: ' + c.reason);
    const { sealed, backup } = await seal(sdk, r, { label: opt.label || 'Sealed file', name: basename(file), bytes });
    const out = opt.out || `sealed-${new Date(opensAt * 1000).toISOString().slice(0, 10)}-${r.identity.slice(2, 8)}`;
    write(out + '.json', JSON.stringify(sealed, null, 1) + '\n'); write(out + '.PRIVATE-backup-key.json', JSON.stringify(backup, null, 1) + '\n');
    console.log(`Sealed. Opens ${sealed.opensAtUtc}; ${holders(c)}.\nPublish:      ${out}.json\nKeep private: ${out}.PRIVATE-backup-key.json\nSHA-256 of your original: ${await sha256(bytes)} (compare after it opens; do not publish it before)`);
  } else if (cmd === 'check' && file) {
    const s = json(file), c = await checkReservation(s);
    console.log(c.ok ? `"${s.label}" opens ${s.opensAtUtc} (confirmed on ${NETWORKS[s.network].name}); ${holders(c)}.` : 'Problem: ' + c.reason);
    if (!c.ok) process.exitCode = 1;
  } else if (cmd === 'open' && file) {
    const s = json(file), k = opt.backup ? { backup: json(opt.backup) } : await requestKey(s).then((a) => { if (a.refused) throw new Error(refusal(s, a.refused)); return { shutterKey: a.key }; });
    const f = await open(sdk, s, k), name = 'opened-' + basename(f.name);
    write(name, f.bytes);
    console.log(`Opened: ${name}, ${f.bytes.length} bytes, SHA-256 ${f.sha256}`);
  } else console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 4).join('\n').replace(/\/\/ /g, ''));
} catch (e) { console.error(e.message); process.exitCode = 1; }
