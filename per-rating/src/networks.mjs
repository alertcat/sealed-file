// The two public Shutter API deployments. "sender" is the account the API registers with; the registry hashes it
// into every identity, so a client can recompute an identity instead of trusting the API's answer.
export const NETWORKS = {
  chiado: {
    name: 'Chiado testnet',
    api: 'https://shutter-api.chiado.staging.shutter.network/api',
    registry: '0x2693a4Fb363AdD4356e6b80Ac5A27fF05FeA6D9F',
    sender: '0xd150bbf86C686de1a25820A94c2C2397e0bC54ab',
    rpc: ['https://rpc.chiadochain.net', 'https://gnosis-chiado-rpc.publicnode.com'],
    explorer: 'https://gnosis-chiado.blockscout.com',
  },
  gnosis: {
    name: 'Gnosis Chain',
    api: 'https://shutter-api.shutter.network/api',
    registry: '0x0baaeA85a5aa87603772cccDd41a07c7D712CEE4', // the address the API really writes to; the API README still lists 0x694e5de9...
    sender: '0x228DefCF37Da29475F0EE2B9E4dfAeDc3b0746bc',
    rpc: ['https://rpc.gnosischain.com', 'https://gnosis-rpc.publicnode.com'],
    explorer: 'https://gnosis.blockscout.com',
  },
};

export async function rpc(net, method, params) {
  let last;
  for (const url of NETWORKS[net].rpc) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
      const j = await r.json();
      if (j.error) throw new Error(j.error.message);
      return j.result;
    } catch (e) { last = e; }
  }
  throw last;
}

/** Call the Shutter API. Never throws on a refusal: a refusal is an answer we want to show. */
export async function api(net, path, body) {
  const r = await fetch(NETWORKS[net].api + path, body
    ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  const text = await r.text();
  let j;
  try { j = JSON.parse(text); } catch { j = { description: text.slice(0, 200) }; }
  return { ok: r.ok, status: r.status, data: j.message ?? j };
}
