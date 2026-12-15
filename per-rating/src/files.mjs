import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
export const root = new URL('../', import.meta.url);
export const csv = (p) => { const [h, ...r] = readFileSync(new URL(p, root), 'utf8').trim().split(/\r?\n/).map((l) => l.split(',')); return r.map((c) => Object.fromEntries(h.map((k, i) => [k, c[i]]))); };
export const load = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
export const save = (p, o) => { const u = new URL(p, root); mkdirSync(new URL('./', u), { recursive: true }); writeFileSync(u, JSON.stringify(o, null, 1) + '\n'); };
export const sha256File = (p) => '0x' + createHash('sha256').update(readFileSync(new URL(p, root))).digest('hex');
export const iso = (s) => new Date(s * 1000).toISOString();
export const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
