// Runs offline: the rounds and keys in fixture.json come from a finished run on the Chiado testnet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { sdk } from '../src/sdk-node.mjs';
import { sealScore, openRecord, checkRecord, tally, signText } from '../src/envelope.mjs';

const fx = JSON.parse(readFileSync(new URL('./fixture.json', import.meta.url)));
const { round, key, early } = fx.time;
const juror = () => privateKeyToAccount(generatePrivateKey());
const repo = 'ethereum/go-ethereum';

test('the network refused the key before the round opened', () => {
  assert.equal(early.open, false);
  assert.match(early.reason, /requested too early/);
});
test('a sealed score opens to the same number, and the record does not show it', async () => {
  const rec = await sealScore(sdk, round, { repo, score: 82, juror: juror() });
  assert.equal('score' in rec, false);
  assert.deepEqual(await openRecord(sdk, round, rec, key), { ok: true, score: 82 });
});
test('the same score sealed twice looks different', async () => {
  const j = juror();
  const [a, b] = [await sealScore(sdk, round, { repo, score: 82, juror: j }), await sealScore(sdk, round, { repo, score: 82, juror: j })];
  assert.notEqual(a.ciphertext, b.ciphertext);
});
test('a ciphertext copied by another juror is rejected when it opens', async () => {
  const a = await sealScore(sdk, round, { repo, score: 82, juror: juror() });
  const thief = juror(), rec = { ...a, juror: thief.address };
  rec.signature = await thief.signMessage({ message: signText(rec) });
  assert.equal((await checkRecord(round, rec)).ok, true);
  const o = await openRecord(sdk, round, rec, key);
  assert.equal(o.ok, false);
  assert.match(o.reason, /copied ciphertext/);
});
test('moving a record to another repository breaks its signature', async () => {
  const a = await sealScore(sdk, round, { repo, score: 82, juror: juror() });
  assert.equal((await checkRecord(round, { ...a, repo: 'argotorg/solidity' })).ok, false);
});
test('a changed ciphertext does not decrypt', async () => {
  const a = await sealScore(sdk, round, { repo, score: 82, juror: juror() });
  const bad = a.ciphertext.slice(0, -2) + (a.ciphertext.endsWith('00') ? '01' : '00');
  await assert.rejects(async () => sdk.decrypt(bad, key));
});
test('the key of another round does not open it', async () => {
  const rec = await sealScore(sdk, round, { repo, score: 82, juror: juror() });
  assert.equal((await openRecord(sdk, round, rec, fx.event.key)).ok, false);
});
test('a round released by an on-chain event opens the same way', async () => {
  assert.equal(fx.event.early.open, false);
  const rec = await sealScore(sdk, fx.event.round, { repo, score: 64.5, juror: juror() });
  assert.deepEqual(await openRecord(sdk, fx.event.round, rec, fx.event.key), { ok: true, score: 64.5 });
});
test('the tally is the mean divided by 100', () => {
  assert.deepEqual(tally([{ repo, score: 80 }, { repo, score: 90 }])[repo], { mean: 0.85, ratings: 2 });
});
