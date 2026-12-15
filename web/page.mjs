import * as sdk from '@shutter-network/shutter-sdk';
import { NETWORKS, checkReservation, refusal, requestKey, reserve } from '../src/shutter.mjs';
import { open, seal, sha256 } from '../src/sealed-file.mjs';

const $ = (id) => document.getElementById(id);
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const say = (id, text, bad) => { $(id).className = 'out' + (bad ? ' bad' : ''); $(id).replaceChildren(...[text].flat()); };
const oops = (e) => { const m = e.message || String(e); return m[0].toUpperCase() + m.slice(1) + (/[.!?"]$/.test(m) ? '' : '.'); };
const link = (text, href) => make('a', { textContent: text, href, target: '_blank', rel: 'noopener' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const date = (s, zone) => new Date(s * 1000).toLocaleString('en-GB', { timeZone: zone, day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(' at ', ', ');
const save = (name, data) => { const a = make('a', { href: URL.createObjectURL(new Blob([data])), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
const lead = (id, on, text) => { $(id).classList.toggle('main', on); if (text) $(id).textContent = text; };
const chosenFile = (zone, name) => $(zone).querySelector('span').replaceChildren(make('b', { textContent: name }), 'Choose another file');
const pretty = (o) => JSON.stringify(o, null, 1) + '\n';
const busy = async (button, label, fn) => { const was = button.textContent; button.disabled = true; button.textContent = label; try { await fn(); } finally { button.disabled = false; button.textContent = was; } };

const online = () => { const on = navigator.onLine; $('net').className = 'net' + (on ? '' : ' offline'); $('net').textContent = on ? 'This computer is online' : 'Offline: sealing still works'; };
addEventListener('online', online); addEventListener('offline', online); online();

// The right-hand side: what anyone sees who holds the sealed file. Opened content is written as text, never as markup.
function sheet({ title, opensAt, state, isOpen, facts = [], sealedText, note, file }) {
  $('sheet').classList.toggle('is-open', !!isOpen);
  $('p-title').textContent = title; $('p-state').textContent = state;
  $('p-date').replaceChildren(...(Number.isFinite(opensAt) ? [date(opensAt, 'UTC').replace(/, (\d\d:\d\d)$/, ','), make('br'), date(opensAt, 'UTC').slice(-5) + ' UTC'] : ['Choose a date']));
  $('p-facts').replaceChildren(...facts.map(([k, v]) => make('div', {}, make('dt', { textContent: k }), make('dd', {}, v))));
  const c = $('p-content'); c.className = 'content' + (file ? ' read' : sealedText ? '' : ' say');
  c.replaceChildren(file ? preview(file) : sealedText || note);
}
function preview({ name, bytes }) {
  let text; try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, 20000)); } catch { /* not text */ }
  if (text === undefined || text.includes('\0')) return `${name} is not a text file. Save it to look at it.`;
  const lines = text.split(/\r?\n/).filter(Boolean).slice(0, 8);
  if (!/\.csv$/i.test(name) || lines.some((l) => l.includes('"'))) return text.slice(0, 1200);
  return make('table', {}, ...lines.map((l, i) => make('tr', {}, ...l.split(',').slice(0, 4).map((v) => make(i ? 'td' : 'th', { textContent: v })))));
}
const holders = (c) => `${c.needed} of ${c.holders} needed to open it early`;

// Seal
let reservation, holding, result;
const network = () => document.querySelector('[name=network]:checked').value;
const chosen = () => Math.floor(Date.parse(`${$('day').value}T${$('time').value}Z`) / 1000);
const title = () => $('label').value.trim() || 'Sealed file';
function draft() {
  if (!$('unseal').hidden) return;
  const t = chosen();
  $('local').textContent = Number.isFinite(t) ? `${date(t)} where you are.` : '';
  if (result) return sheet({ title: result.sealed.label, opensAt: result.sealed.opensAt, state: 'Sealed', facts: holding, sealedText: result.sealed.data.slice(0, 900) });
  if (reservation) return sheet({ title: title(), opensAt: reservation.opensAt, state: 'Time reserved', facts: holding, note: 'Choose a file. Its sealed text appears here.' });
  sheet({ title: title(), opensAt: t, state: 'Not sealed yet', facts: [['Network', NETWORKS[network()].name]], note: 'People see the title and the opening time. Everything else in the file stays unreadable until then.' });
}
{ const d = new Date(Date.now() + 180000).toISOString(); $('day').value = d.slice(0, 10); $('time').value = d.slice(11, 16); }
for (const e of [$('day'), $('time'), $('label'), ...document.querySelectorAll('[name=network]')]) e.addEventListener('input', draft);

$('reserve').onclick = async () => { await busy($('reserve'), 'Checking on chain', async () => {
  const opensAt = chosen();
  if (!(opensAt > Date.now() / 1000 + 45)) return say('reserved', 'Choose a time at least one minute from now.', true);
  try {
    say('reserved', 'This takes about 20 seconds.');
    const r = await reserve(network(), opensAt);
    let c; for (let i = 0; i < 40; i++) { await sleep(3000); c = await checkReservation(r); if (!c.pending) break; }
    if (!c.ok) throw new Error(c.reason);
    const n = NETWORKS[r.network];
    reservation = r; result = undefined;
    holding = [['Confirmed on', n.name], ['Key holders', holders(c)], ['Reservation', r.registrationTx.slice(0, 18)]];
    say('reserved', ['Reserved and confirmed on chain. ', link('See the transaction', `${n.explorer}/tx/${r.registrationTx}`)]);
    $('file').disabled = false; $('s2').classList.remove('off'); $('s3').classList.add('off'); $('saveSealed').disabled = $('saveBackup').disabled = true; say('sealed', '');
  } catch (e) { say('reserved', oops(e), true); }
  draft();
}); if (reservation) lead('reserve', false, 'Reserve another time'); };
$('file').onchange = async () => {
  const f = $('file').files[0]; if (!f) return;
  try {
    const bytes = new Uint8Array(await f.arrayBuffer());
    result = await seal(sdk, reservation, { label: title(), name: f.name, bytes });
    say('sealed', `${f.name} is sealed. Fingerprint of your original, to keep to yourself until it opens: ${await sha256(bytes)}`);
    $('s3').classList.remove('off'); $('saveSealed').disabled = $('saveBackup').disabled = false; chosenFile('drop-file', f.name);
  } catch (e) { say('sealed', oops(e), true); }
  draft();
};
const stem = () => `sealed-${result.sealed.opensAtUtc.slice(0, 10)}-${result.sealed.identity.slice(2, 8)}`;
$('saveSealed').onclick = () => save(stem() + '.json', pretty(result.sealed));
$('saveBackup').onclick = () => save(stem() + '.PRIVATE-backup-key.json', pretty(result.backup));

// Open
let sealed, original, seen;
const readJson = async (input) => JSON.parse(await input.files[0].text());
function looked() {
  if ($('unseal').hidden) return;
  if (!sealed) return sheet({ title: 'No file chosen', opensAt: NaN, state: '', note: 'Choose a sealed file to see its title, its opening time and how many key holders could open it early.' });
  $('p-date').textContent = '';
  sheet({ title: sealed.label, opensAt: sealed.opensAt, state: original ? 'Open' : 'Sealed', isOpen: original, facts: seen, sealedText: sealed.data.slice(0, 900), file: original });
}
$('check').onchange = async () => {
  if (!$('check').files[0]) return;
  sealed = original = undefined; $('saveOriginal').hidden = $('actions').hidden = true; say('c-open', ''); say('c-check', 'Checking on chain.'); $('backup').value = '';
  try {
    const s = await readJson($('check'));
    if (s.format !== 'sealed-file/1' || !NETWORKS[s.network]) throw new Error('This is not a sealed file.');
    const c = await checkReservation(s), n = NETWORKS[s.network];
    sealed = s; seen = c.ok ? [['Confirmed on', n.name], ['Key holders', holders(c)], ['Reservation', link(s.registrationTx.slice(0, 18), `${n.explorer}/tx/${s.registrationTx}`)]] : [['Problem', oops({ message: c.reason })]];
    say('c-check', c.ok ? `The opening time is confirmed on ${n.name}: ${date(s.opensAt)} where you are.` : `Problem: ${c.reason}.`, !c.ok);
    $('actions').hidden = false; chosenFile('drop-check', $('check').files[0].name); lead('open', true);
  } catch (e) { say('c-check', e instanceof SyntaxError ? 'This is not a sealed file.' : oops(e), true); }
  looked();
};
const opened = (f) => { original = f; say('c-open', `${f.name}, ${f.bytes.length.toLocaleString('en-GB')} bytes. Fingerprint: ${f.sha256}`); $('saveOriginal').hidden = false; lead('open', false); looked(); };
$('open').onclick = () => busy($('open'), 'Asking for the key', async () => {
  try {
    const a = await requestKey(sealed);
    if (a.refused) return say('c-open', refusal(sealed, a.refused), true);
    opened(await open(sdk, sealed, { shutterKey: a.key }));
  } catch (e) { say('c-open', oops(e), true); }
});
$('backup').onchange = async () => { if ($('backup').files[0]) try { opened(await open(sdk, sealed, { backup: await readJson($('backup')) })); } catch (e) { say('c-open', e instanceof SyntaxError ? 'This is not a backup key.' : oops(e), true); } };
$('saveOriginal').onclick = () => save(original.name, original.bytes);

// Tabs and drop targets
function show(which) {
  for (const [tab, panel] of [['tab-seal', 'seal'], ['tab-open', 'unseal']]) { const on = panel === which; $(tab).setAttribute('aria-selected', on); $(tab).tabIndex = on ? 0 : -1; $(panel).hidden = !on; }
  draft(); looked();
}
$('tab-seal').onclick = () => show('seal'); $('tab-open').onclick = () => show('unseal');
for (const t of ['tab-seal', 'tab-open']) $(t).onkeydown = (e) => { if (/^Arrow(Left|Right)$/.test(e.key)) { const o = t === 'tab-seal' ? 'tab-open' : 'tab-seal'; $(o).click(); $(o).focus(); } };
for (const [zone, input] of [['drop-file', 'file'], ['drop-check', 'check']]) {
  const z = $(zone), over = (on) => (e) => { e.preventDefault(); z.classList.toggle('over', on && !$(input).disabled); };
  z.ondragover = over(true); z.ondragleave = over(false);
  z.ondrop = (e) => { over(false)(e); if ($(input).disabled || !e.dataTransfer.files[0]) return; $(input).files = e.dataTransfer.files; $(input).dispatchEvent(new Event('change')); };
}
addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => e.preventDefault());
show(location.hash === '#open' ? 'unseal' : 'seal');
