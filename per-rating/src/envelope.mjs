// One sealed score. The plaintext repeats the round, the repository and the juror, and the juror signs the ciphertext:
//   a copied ciphertext names somebody else, so it is rejected when it opens;
//   a record moved to another repository or juror fails its signature, before anything is opened.
import { hexToString, keccak256, recoverMessageAddress, stringToHex } from 'viem';
import { randomNonce } from './rounds.mjs';

const sigmaHex = () => '0x' + [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
export const signText = (r) => `Sealed juror score v1\nround: ${r.round}\nrepository: ${r.repo}\nciphertext: ${keccak256(r.ciphertext)}`;

export async function sealScore(sdk, round, { repo, score, juror }) {
  if (!(score >= 0 && score <= 100)) throw new Error('a score is a number from 0 to 100');
  const plain = JSON.stringify({ v: 1, round: round.identity, repo, juror: juror.address, score, salt: randomNonce() });
  const ciphertext = await sdk.encryptData(stringToHex(plain), round.identity, round.eonKey, sigmaHex());
  const rec = { v: 1, round: round.identity, repo, juror: juror.address, ciphertext };
  return { ...rec, signature: await juror.signMessage({ message: signText(rec) }) };
}

/** Checks anyone can run while the score is still sealed. */
export async function checkRecord(round, rec) {
  if (rec.round !== round.identity) return { ok: false, reason: 'sealed for another round' };
  let who;
  try { who = await recoverMessageAddress({ message: signText(rec), signature: rec.signature }); } catch { return { ok: false, reason: 'unreadable signature' }; }
  return who.toLowerCase() === rec.juror.toLowerCase() ? { ok: true } : { ok: false, reason: 'not signed by this juror for this repository' };
}

export async function openRecord(sdk, round, rec, key) {
  const c = await checkRecord(round, rec);
  if (!c.ok) return c;
  let p;
  try { p = JSON.parse(hexToString(await sdk.decrypt(rec.ciphertext, key))); } catch { return { ok: false, reason: 'does not decrypt with this key' }; }
  if (p.round !== rec.round || p.repo !== rec.repo || String(p.juror).toLowerCase() !== rec.juror.toLowerCase()) return { ok: false, reason: 'the content names another juror, repository or round (copied ciphertext)' };
  if (!(p.score >= 0 && p.score <= 100)) return { ok: false, reason: 'not a score from 0 to 100' };
  return { ok: true, score: p.score };
}

/** Mean score per repository, divided by 100: the number Deep Funding's originality markets settle on. */
export function tally(opened) {
  const by = {};
  for (const o of opened) (by[o.repo] ??= []).push(o.score);
  return Object.fromEntries(Object.entries(by).map(([repo, s]) => [repo, { mean: s.reduce((a, b) => a + b, 0) / s.length / 100, ratings: s.length }]));
}
