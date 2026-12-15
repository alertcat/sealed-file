// The public test on Gnosis Chain: seal the published Round 1 averages, ask early, open on time, compare. Writes run.txt.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
const dir = 'evidence/gnosis-run/', file = dir + 'round-1-averages.csv', log = [], now = () => new Date().toISOString().slice(0, 19) + 'Z';
const run = (args, shown) => { let out; try { out = execFileSync('node', ['cli.mjs', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { out = String(e.stdout || '') + String(e.stderr || ''); } log.push(`${now()} $ node cli.mjs ${shown}`, out.trim(), ''); return out; };
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
copyFileSync('sample.csv', file);
const at = new Date(Math.ceil((Date.now() + 240000) / 60000) * 60000).toISOString().replace(':00.000Z', 'Z');
run(['seal', file, '--opens', at, '--label', 'Public Round 1 averages', '--out', dir + 'sealed'], `seal round-1-averages.csv --opens ${at}`);
run(['open', dir + 'sealed.json'], 'open sealed.json');
await new Promise((r) => setTimeout(r, Date.parse(at) - Date.now() + 6000));
let out = ''; for (let i = 0; i < 12 && !/^Opened/m.test(out); i++) { if (i) { log.splice(-3); await new Promise((r) => setTimeout(r, 4000)); } out = run(['open', dir + 'sealed.json'], 'open sealed.json'); }
const back = 'opened-round-1-averages.csv'; log.push(`identical to the original: ${existsSync(back) && sha(back) === sha(file)}`);
writeFileSync(dir + 'run.txt', log.join('\n') + '\n'); console.log(log.join('\n'));
