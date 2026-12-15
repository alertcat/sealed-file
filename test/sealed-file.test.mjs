// Offline. The reservations and released keys in fixture.json come from the Chiado testnet (test/make-fixture.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { open, seal } from '../src/sealed-file.mjs';
import { sdk } from '../src/sdk-node.mjs';
const { a, b } = JSON.parse(readFileSync(new URL('fixture.json', import.meta.url)));
const enc = new TextEncoder(), file = enc.encode('repo,score\nexample/one,82\nexample/two,100\n');
const make = (bytes = file, label = 'Test') => seal(sdk, a.r, { label, name: 'scores.csv', bytes });
const shutterKey = a.key;

test('Shutter refused the key before the opening time', () => assert.match(a.early.refused, /requested too early/));
test('the released key restores the exact file and name', async () => {
  const { sealed } = await make(), f = await open(sdk, sealed, { shutterKey });
  assert.deepEqual([f.name, [...f.bytes]], ['scores.csv', [...file]]);
});
test('the backup key restores the same file without Shutter', async () => {
  const { sealed, backup } = await make(), f = await open(sdk, sealed, { backup });
  assert.deepEqual([...f.bytes], [...file]);
});
test('the sealed file shows neither the content, the name, nor the size', async () => {
  const x = (await make()).sealed, y = (await make(enc.encode('repo,score\nexample/one,7\n'))).sealed;
  assert.equal(/scores\.csv|example/.test(JSON.stringify(x)), false);
  assert.equal(x.data.length, y.data.length);
});
test('sealing the same file twice gives unrelated results', async () => assert.notEqual((await make()).sealed.data, (await make()).sealed.data));
test('changing the title, the opening time or the data stops it from opening', async () => {
  const { sealed, backup } = await make();
  const data = (sealed.data[40] === 'A' ? 'B' : 'A');
  for (const change of [{ label: 'Other' }, { opensAt: sealed.opensAt + 1 }, { data: sealed.data.slice(0, 40) + data + sealed.data.slice(41) }])
    await assert.rejects(open(sdk, { ...sealed, ...change }, { backup }), /changed after sealing/);
});
test('the publisher cannot pass off another file or key', async () => {
  const { sealed, backup } = await make(), other = await make(enc.encode('repo,score\nexample/one,1\n'));
  await assert.rejects(open(sdk, sealed, { backup: other.backup }), /does not match the one fixed/);
  await assert.rejects(open(sdk, { ...sealed, sealedKey: other.sealed.sealedKey }, { shutterKey }), /does not match the one fixed/);
  assert.ok(backup);
});
test('the key of another reservation does not open it', async () => assert.rejects(open(sdk, (await make()).sealed, { shutterKey: b.key })));
