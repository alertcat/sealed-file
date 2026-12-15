// Everything that talks to the network: reserve an opening time, check the reservation on chain, ask for the key.
// No function in this file ever receives the file or its encryption key.
import { concat, decodeAbiParameters, encodeAbiParameters, keccak256, toFunctionSelector } from 'viem';

// Contract addresses: github.com/shutter-network/shutter-keyper-assets
// (gnosis: branch shutter-api-gnosis-1003, chiado: shutter-api-chiado-102000). "sender" is the API's own account.
export const NETWORKS = {
  gnosis: {
    name: 'Gnosis Chain',
    api: 'https://shutter-api.shutter.network/api',
    rpc: ['https://rpc.gnosischain.com', 'https://gnosis-rpc.publicnode.com'],
    sender: '0x228DefCF37Da29475F0EE2B9E4dfAeDc3b0746bc',
    registry: '0x0baaeA85a5aa87603772cccDd41a07c7D712CEE4',
    keyperSets: '0x317e652E8Eb8b3a1D35a60355Dd3647fd2A56b66',
    keys: '0x4624d7dC78A5334D79b81e1A3010942951d9BbEB',
    explorer: 'https://gnosis.blockscout.com',
  },
  chiado: {
    name: 'Chiado testnet',
    api: 'https://shutter-api.chiado.staging.shutter.network/api',
    rpc: ['https://rpc.chiadochain.net', 'https://gnosis-chiado-rpc.publicnode.com'],
    sender: '0xd150bbf86C686de1a25820A94c2C2397e0bC54ab',
    registry: '0x2693a4Fb363AdD4356e6b80Ac5A27fF05FeA6D9F',
    keyperSets: '0xEf2F473f64C11e1CF234D75947643e76f7CD115D',
    keys: '0x46D286f0F3D42b726B1bdc241FA4b8b5BC881A0f',
    explorer: 'https://gnosis-chiado.blockscout.com',
  },
};

async function api(net, path, body) {
  const r = await fetch(NETWORKS[net].api + path, body
    ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  const text = await r.text();
  let j; try { j = JSON.parse(text); } catch { j = { description: text.slice(0, 200) }; }
  return { ok: r.ok, data: j.message ?? j };
}

// Read a contract through two independent nodes. If both answer, they must agree.
async function read(net, to, signature, inputs, args, outputs) {
  const data = concat([toFunctionSelector(signature), ...(inputs.length ? [encodeAbiParameters(inputs.map((type) => ({ type })), args)] : [])]);
  const answers = (await Promise.allSettled(NETWORKS[net].rpc.map(async (url) => {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to, data }, 'latest'] }) });
    const j = await r.json();
    if (j.error || !j.result) throw new Error(j.error?.message || 'empty answer');
    return j.result;
  }))).filter((a) => a.status === 'fulfilled').map((a) => a.value);
  if (!answers.length) throw new Error(`no ${NETWORKS[net].name} node answered`);
  if (new Set(answers).size > 1) throw Object.assign(new Error('two nodes gave different answers'), { disagree: true });
  return decodeAbiParameters(outputs.map((type) => ({ type })), answers[0]);
}

export async function reserve(network, opensAt) {
  const identityPrefix = '0x' + [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const r = await api(network, '/time/register_identity', { decryptionTimestamp: opensAt, identityPrefix });
  if (!r.ok) throw new Error(`Shutter refused the reservation: ${r.data.description || 'no reason given'}`);
  return { network, opensAt, identityPrefix, identity: r.data.identity, eon: r.data.eon, eonKey: r.data.eon_key, registrationTx: r.data.tx_hash };
}

/** Do not trust the API: confirm on chain that this reservation opens when it says, and that the encryption key is the
 *  one Shutter's key holders published. Returns how many holders there are and how many it takes to open. */
export async function checkReservation(r) {
  const n = NETWORKS[r.network];
  if (keccak256(concat([r.identityPrefix, n.sender])) !== r.identity) return { ok: false, reason: 'the reservation number does not match its own data' };
  let time;
  try { [, time] = await read(r.network, n.registry, 'registrations(bytes32)', ['bytes32'], [r.identity], ['uint64', 'uint64']); } catch (e) {
    if (!e.disagree) throw e; // just after the transaction, one node can be a block behind the other
    return { ok: false, pending: true, reason: 'the two nodes do not agree on this reservation yet' };
  }
  if (time === 0n) return { ok: false, pending: true, reason: 'the reservation is not on chain yet' };
  if (Number(time) !== r.opensAt) return { ok: false, reason: `the chain says this opens ${new Date(Number(time) * 1000).toISOString()}` };
  const [key] = await read(r.network, n.keys, 'getEonKey(uint64)', ['uint64'], [BigInt(r.eon)], ['bytes']);
  if (key.toLowerCase() !== r.eonKey.toLowerCase()) return { ok: false, reason: 'the encryption key is not the one the key holders published' };
  const [set] = await read(r.network, n.keyperSets, 'getKeyperSetAddress(uint64)', ['uint64'], [BigInt(r.eon)], ['address']);
  const [members] = await read(r.network, set, 'getMembers()', [], [], ['address[]']);
  const [threshold] = await read(r.network, set, 'getThreshold()', [], [], ['uint64']);
  return { ok: true, holders: members.length, needed: Number(threshold) };
}

export async function requestKey(r) {
  const a = await api(r.network, `/time/get_decryption_key?identity=${r.identity}`);
  return a.ok && a.data.decryption_key ? { key: a.data.decryption_key } : { refused: a.data.description || 'no answer' };
}

export const refusal = (r, reason) => (Date.now() / 1000 < r.opensAt
  ? `Still sealed until ${new Date(r.opensAt * 1000).toISOString().slice(0, 16).replace('T', ' ')} UTC. Shutter answered: "${reason}".`
  : `The opening time has passed, but Shutter has not released the key yet. Try again in a minute. Shutter answered: "${reason}".`);
