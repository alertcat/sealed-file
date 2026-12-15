// Writes the website to ../public. Every value on the page comes from the mainnet test in ../evidence/gnosis-run, so nothing on it is made up.
import { createHash } from 'node:crypto';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
process.chdir(import.meta.dirname);
const OUT = '../public/', E = '../evidence/gnosis-run/', s = JSON.parse(readFileSync(E + 'sealed.json', 'utf8')), csv = readFileSync(E + 'round-1-averages.csv'), log = readFileSync(E + 'run.txt', 'utf8');
if (!/identical to the original: true/.test(log)) throw new Error('the run in evidence/ did not finish');
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const rows = csv.toString().trim().split(/\r?\n/).slice(1).map((l) => l.split(','));
const line = (k, v) => `<b>${k}</b> ${esc(v)}`;
const at = new Date(s.opensAt * 1000), gb = (o) => at.toLocaleString('en-GB', { timeZone: 'UTC', ...o });
const [sealRun, early, late] = log.split(/^\S+Z (?=\$ node)/m).slice(1).map((b) => b.trim().split('\n'));
const fill = {
  FILE: 'round-1-averages.csv', LABEL: esc(s.label), DAY: gb({ day: 'numeric', month: 'long', year: 'numeric' }), TIME: gb({ hour: '2-digit', minute: '2-digit' }),
  TERMINAL: `<span class="sf-long"><b>${esc(sealRun[0])}</b>\n${esc(sealRun[1])}\n\n<b>${esc(early[0])}</b>\n${esc(early.slice(1).join('\n').trim())}\n\n</span><b>${esc(late[0])}</b>\n<i>${esc(late[1].split(', SHA')[0])}</i><span class="sf-long">\nSHA-256 ${esc(late[1].split('SHA-256 ')[1])}</span>`,
  CHECK: s.keyCheck.slice(0, 34),
  BACKUP: `<b>note</b> Keep this private until the opening time. It opens the sealed file without Shutter.\n<b>identity</b> ${s.identity}\n<b>key</b> hidden`,
  TX_URL: 'https://gnosis.blockscout.com/tx/' + s.registrationTx, TX_SHORT: s.registrationTx.slice(0, 18), NAME: `sealed-${s.opensAtUtc.slice(0, 10)}-${s.identity.slice(2, 8)}`,
  HEX_SHORT: s.data.slice(0, 120), HEX_HERO: s.data.slice(0, 420), SHA: '0x' + createHash('sha256').update(csv).digest('hex'),
  JSON: [line('label', s.label), line('opensAt', s.opensAtUtc), line('network', s.network), line('identity', s.identity), line('keyCheck', s.keyCheck), line('sealedKey', s.sealedKey.slice(0, 190)), line('data', s.data.slice(0, 900))].join('\n'),
  ROWS: rows.slice(0, 15).map((r) => `<tr><td>${esc(r[0])}</td><td>${Number(r[2]).toFixed(2)}</td><td>${r[3]}</td></tr>`).join(''),
};
writeFileSync(OUT + 'index.html', readFileSync('index.src.html', 'utf8').replace(/\{\{(\w+)\}\}/g, (_, k) => fill[k]));
writeFileSync(OUT + 'favicon.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="5" fill="#0f0f0f"/><path d="M5 17a7 7 0 0 1 14 0" fill="none" stroke="#dafa9c" stroke-width="3.2"/></svg>');
for (const f of ['sealed-file.html', 'licences.txt']) copyFileSync('../dist/' + f, OUT + f);
console.log('public/ written');
