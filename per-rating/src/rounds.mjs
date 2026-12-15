// A round is one Shutter identity. Every score of the round is encrypted to it, so every score opens together.
//   time  round: the keypers release the key at a fixed moment.
//   event round: the keypers release the key when the organiser's closing transaction is mined.
import { concat, decodeFunctionResult, encodeFunctionData, keccak256, stringToHex } from 'viem';
import { NETWORKS, api, rpc } from './networks.mjs';

const REGISTRY_ABI = [{
  type: 'function', name: 'registrations', stateMutability: 'view', inputs: [{ type: 'bytes32', name: 'identity' }],
  outputs: [{ type: 'uint64', name: 'eon' }, { type: 'uint64', name: 'timestamp' }],
}];
const CLOSE_EVENT = 'IdentityRegistered(uint64 eon, bytes32 identityPrefix, address sender, uint64 timestamp)';
const tag = (...parts) => keccak256(stringToHex(['sealed-scores/v1', ...parts].join('|')));
export const randomNonce = () => '0x' + [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

function must(res, what) {
  if (!res.ok) throw new Error(`${what}: ${res.data.description || res.status}${res.data.metadata ? ` (${res.data.metadata})` : ''}`);
  return res.data;
}

export async function createTimeRound(net, { id, opensAt, nonce = randomNonce() }) {
  const identityPrefix = tag('round', id, nonce);
  const d = must(await api(net, '/time/register_identity', { decryptionTimestamp: opensAt, identityPrefix }), 'register round');
  return { v: 1, network: net, mode: 'time', id, nonce, opensAt, identityPrefix, identity: d.identity, eon: d.eon, eonKey: d.eon_key, registrationTx: d.tx_hash };
}

// The closing signal is itself a registration in the Shutter registry: it costs the organiser one transaction and needs
// no contract of their own. Any contract event works the same way.
export async function createEventRound(net, { id, ttlBlocks = 2000, nonce = randomNonce() }) {
  const identityPrefix = tag('round', id, nonce), closeSignal = tag('close', id, nonce);
  const t = must(await api(net, '/event/compile_trigger_definition', {
    contract: NETWORKS[net].registry, eventSig: CLOSE_EVENT, arguments: [{ name: 'identityPrefix', op: 'eq', bytes: closeSignal }],
  }), 'compile trigger');
  const d = must(await api(net, '/event/register_identity', { triggerDefinition: t.trigger_definition, identityPrefix, ttl: ttlBlocks }), 'register round');
  return { v: 1, network: net, mode: 'event', id, nonce, ttlBlocks, closeSignal, trigger: t.trigger_definition, identityPrefix, identity: d.identity, eon: d.eon, eonKey: d.eon_key, registrationTx: d.tx_hash };
}

export async function closeRound(round) {
  const d = must(await api(round.network, '/time/register_identity', { decryptionTimestamp: Math.floor(Date.now() / 1000) + 120, identityPrefix: round.closeSignal }), 'close round');
  return d.tx_hash;
}

/** What a juror's client must check before encrypting: the identity is the one this round describes, and the registry
 *  will not release its key earlier than announced. Without this, whoever runs the page could show one date and register another. */
export async function checkRound(round) {
  const n = NETWORKS[round.network];
  if (tag('round', round.id, round.nonce) !== round.identityPrefix) return { ok: false, reason: 'the identity does not belong to this round' };
  if (round.mode === 'event') return { ok: true, onChain: false, reason: 'event rounds: read the trigger in the registration transaction' };
  if (keccak256(concat([round.identityPrefix, n.sender])) !== round.identity) return { ok: false, reason: 'the identity was not derived from this prefix' };
  const raw = await rpc(round.network, 'eth_call', [{ to: n.registry, data: encodeFunctionData({ abi: REGISTRY_ABI, functionName: 'registrations', args: [round.identity] }) }, 'latest']);
  const [, ts] = decodeFunctionResult({ abi: REGISTRY_ABI, functionName: 'registrations', data: raw });
  if (ts === 0n) return { ok: false, pending: true, reason: 'the registration is not mined yet' };
  if (Number(ts) !== round.opensAt) return { ok: false, reason: `the registry says ${new Date(Number(ts) * 1000).toISOString()}, the round says ${new Date(round.opensAt * 1000).toISOString()}` };
  return { ok: true, onChain: true, opensAt: Number(ts) };
}

/** Ask the network for the key. Before the round opens this returns the network's refusal. */
export async function requestKey(round) {
  const path = round.mode === 'event'
    ? `/event/get_decryption_key?identity=${round.identity}&eon=${round.eon}` : `/time/get_decryption_key?identity=${round.identity}`;
  const r = await api(round.network, path);
  return r.ok && r.data.decryption_key ? { open: true, key: r.data.decryption_key } : { open: false, status: r.status, reason: r.data.description || 'no answer' };
}
