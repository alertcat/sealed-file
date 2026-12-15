// Replay the 51 public juror ratings of Deep Funding's first originality round through sealing.
//   node scripts/replay-r1.mjs seal <chiado|gnosis> <minutes until it opens>
//   node scripts/replay-r1.mjs open <chiado|gnosis>
// The public file does not say which juror gave which rating, so every rating is signed with its own throwaway key.
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { api } from '../src/networks.mjs';
import { createTimeRound, checkRound, requestKey } from '../src/rounds.mjs';
import { openRecord, sealScore, tally } from '../src/envelope.mjs';
import { sdk } from '../src/sdk-node.mjs';
import { csv, iso, load, save, sha256File, sleep } from '../src/files.mjs';

const [stage, net = 'chiado', minutes = '3'] = process.argv.slice(2), dir = `evidence/r1-replay-${net}/`;
const now = () => new Date().toISOString();

if (stage === 'seal') {
  const ratings = csv('data/r1_ratings.csv');
  const round = process.argv[5] === 'reuse' ? load(dir + 'round.json') : await createTimeRound(net, { id: 'deep-funding-originality-r1-replay', opensAt: Math.floor(Date.now() / 1000) + Math.round(Number(minutes) * 60) });
  save(dir + 'round.json', round);
  let chk; do { await sleep(5); chk = await checkRound(round); } while (chk.pending);
  if (!chk.ok) throw new Error(chk.reason);
  console.log('round registered, opens', iso(round.opensAt), round.registrationTx);
  const records = [];
  for (const r of ratings) records.push(await sealScore(sdk, round, { repo: r.repo, score: Number(r.score), juror: privateKeyToAccount(generatePrivateKey()) }));
  save(dir + 'sealed.json', records);
  // Timestamp the sealed file: its SHA-256 goes into the registry as the prefix of a second registration.
  const fingerprint = sha256File(dir + 'sealed.json');
  const a = await api(net, '/time/register_identity', { decryptionTimestamp: round.opensAt, identityPrefix: fingerprint });
  if (!a.ok) throw new Error('anchor: ' + a.data.description);
  save(dir + 'anchor.json', { sha256: fingerprint, tx: a.data.tx_hash });
  const early = await requestKey(round);
  save(dir + 'early-request.json', { at: now(), ...early });
  console.log(`${records.length} scores sealed, fingerprint ${fingerprint}\nanchored in ${a.data.tx_hash}\nkey requested early: ${early.open ? 'RELEASED' : early.reason}`);
} else if (stage === 'open') {
  const round = load(dir + 'round.json'), records = load(dir + 'sealed.json');
  const wait = round.opensAt - Date.now() / 1000;
  if (wait > 0) { console.log('waiting', Math.ceil(wait), 's'); await sleep(wait + 2); }
  let k; for (let i = 0; i < 8 && !k?.open; i++) { if (i) await sleep(8); k = await requestKey(round); }
  if (!k.open) throw new Error('no key yet: ' + k.reason);
  save(dir + 'key.json', { key: k.key, receivedAt: now() });
  const opened = [];
  for (const rec of records) opened.push({ repo: rec.repo, juror: rec.juror, ...(await openRecord(sdk, round, rec, k.key)) });
  save(dir + 'opened.json', opened);
  const t = tally(opened.filter((o) => o.ok)), targets = csv('data/public_leaderboard_targets.csv');
  const rows = targets.map((x) => ({ repo: x.repo, published: Number(x.originality), opened: t[x.repo]?.mean, ratings: t[x.repo]?.ratings }));
  const same = rows.filter((r) => Math.abs(r.published - r.opened) < 5e-5).length;
  save(dir + 'report.json', { network: net, opensAt: iso(round.opensAt), scores: records.length, openedOk: opened.filter((o) => o.ok).length, repositories: rows.length, identicalToPublished: same, rows });
  console.log(`opened ${opened.filter((o) => o.ok).length}/${records.length}; repository averages identical to the published targets: ${same}/${rows.length}`);
} else console.log('usage: replay-r1.mjs seal|open <chiado|gnosis> [minutes]');
