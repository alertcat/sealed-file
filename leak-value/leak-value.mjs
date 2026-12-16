// How much could one person earn by reading the Round 3 originality scores before the markets resolve?
//   node leak-value.mjs             works out result.txt from snapshot.json: no network, nothing to install
//   node leak-value.mjs snapshot    first reads the 98 markets from Optimism at one block and saves snapshot.json
// No Round 3 score is used or guessed. Each case assumes that every score differs from its market price by the same amount.
import { readFileSync, writeFileSync } from 'node:fs';
const FEE = 0.0001, at = (f) => new URL(f, import.meta.url);
if (process.argv[2] === 'snapshot') writeFileSync(at('snapshot.json'), JSON.stringify(await snapshot(), null, 1));

const snap = JSON.parse(readFileSync(at('snapshot.json'), 'utf8')), N = snap.markets.length;
// A pool as price ranges in "repository tokens per outcome token", each with constant liquidity L in whole tokens.
function pool(p) {
  const sqrt = Number(BigInt(p.sqrtPriceX96)) / 2 ** 96, flip = (x) => (p.outcomeIsToken0 ? x : 1 / x), ranges = [];
  let L = 0; p.ticks.forEach(([t, net], i) => { L += Number(BigInt(net)) / 1e18; if (i + 1 < p.ticks.length) ranges.push([1.0001 ** t, 1.0001 ** p.ticks[i + 1][0]].map(flip).sort((a, b) => a - b).concat(L)); });
  return { price: flip(sqrt * sqrt), ranges };
}
// Move one pool to the price `end`, fee included. Returns what the trader gains (+) or gives (-) in outcome tokens and coins.
function trade({ price, ranges }, end) {
  const buy = end * (1 - FEE) > price, stop = buy ? end * (1 - FEE) : end / (1 - FEE);
  if (!buy && stop >= price) return { tokens: 0, coins: 0 };
  let tokens = 0, coins = 0;
  for (const [lo, hi, L] of ranges) { const a = Math.max(lo, Math.min(price, stop)), b = Math.min(hi, Math.max(price, stop)); if (b > a) { tokens += L * (1 / Math.sqrt(a) - 1 / Math.sqrt(b)); coins += L * (Math.sqrt(b) - Math.sqrt(a)); } }
  return buy ? { tokens, coins: -coins / (1 - FEE) } : { tokens: -tokens / (1 - FEE), coins };
}
const rows = snap.markets.map((m) => { const up = pool(m.up), down = pool(m.down); return { repo: m.repo, up, down, mid: (up.price + 1 - down.price) / 2 }; });
// One market whose true score is the price plus d. UP pays s and DOWN pays 1 - s. Tokens to sell are made by splitting one
// coin into one UP and one DOWN, which together always pay back one coin. With less money the trader stops earlier.
function market(r, d, money = Infinity) {
  const s = Math.min(1, Math.max(0, r.mid + d));
  const go = (x) => { const u = trade(r.up, x), w = trade(r.down, 1 - x); return { profit: u.tokens * s + u.coins + w.tokens * (1 - s) + w.coins, needs: Math.max(0, -u.tokens, -w.tokens) + Math.max(0, -u.coins - w.coins) }; };
  const full = go(s); if (full.needs <= money) return full;
  let near = r.mid, far = s; for (let i = 0; i < 50; i++) { const x = (near + far) / 2; if (go(x).needs <= money) near = x; else far = x; }
  return go(near);
}
// One sUSDS splits into one coin of each repository, and the coins share that sUSDS equally when the round is resolved. So the
// total in sUSDS is the average over the markets, and the money needed is the largest need of any single market.
const sum = (a) => a.reduce((x, y) => x + y, 0), avg = (a) => sum(a) / a.length, f = (x, n = 1) => x.toFixed(n), median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const total = (d, money) => avg(rows.map((r) => market(r, d, money).profit)), free = total(0), two = (d, money) => (total(d, money) + total(-d, money)) / 2 - free;
const r1 = readFileSync(at('round-1-averages.csv'), 'utf8').trim().split(/\r?\n/).slice(1).map((l) => l.split(',')), off = r1.map((x) => +x[2] - avg(r1.map((y) => +y[2])));
const alone = r1.filter((x) => +x[3] === 1).length, top = rows.map((r) => ({ repo: r.repo, v: (market(r, 0.1).profit + market(r, -0.1).profit) / 2 / N })).sort((a, b) => b.v - a.v);
const out = [
  `Round 3 originality markets on Optimism, block ${snap.block} (${snap.time}): ${N} markets, ${2 * N} pools`,
  '',
  'What one person earns who knows every result early and trades each pool once to its true value, in sUSDS',
  '  distance of every       average of both    all scores    all scores    money needed    with only',
  '  score from its price    directions         higher        lower         for all of it    1,000 sUSDS',
  ...[0.05, 0.1, 0.2].map((d) => `  ${f(d, 2).padEnd(24)}${f(two(d), 0).padEnd(19)}${f(total(d) - free, 0).padEnd(14)}${f(total(-d) - free, 0).padEnd(14)}${f(Math.max(...rows.flatMap((r) => [market(r, d).needs, market(r, -d).needs])), 0).padEnd(17)}${f(two(d, 1000), 0)}`),
  `  as Round 1 spread *     ${f(avg(off.map((d) => total(d))) - free, 0).padEnd(64)}${f(avg(off.map((d) => total(d, 1000))) - free, 0)}`,
  `* Round 1's ${r1.length} published averages lie ${f(avg(off.map(Math.abs)), 2)} from their own mean on average. This row uses those ${r1.length} distances.`,
  `Not counted: ${f(free, 2)} sUSDS that anyone can earn today without knowing a score, where UP and DOWN do not add up to 1.`,
  '',
  `One result instead of all ${N}, at a distance of 0.10: median ${f(median(top.map((t) => t.v)), 2)} sUSDS. The largest:`,
  ...top.slice(0, 5).map((t) => `  ${f(t.v, 2)}  ${t.repo}`),
  `The ten largest markets hold ${f((100 * sum(top.slice(0, 10).map((t) => t.v))) / sum(top.map((t) => t.v)), 0)}% of the total.`,
  '',
  `In Round 1, ${alone} of ${r1.length} repositories had a single rating: one juror knew the final result the moment they gave it.`,
  `With the same share in ${N} markets, about ${f((alone / r1.length) * N, 0)} results would each be known to one juror before any file exists.`,
  '',
  `Checked on the chain at the same block: ${snap.checks.join('; ')}.`,
].join('\n');
writeFileSync(at('result.txt'), out + '\n'); console.log(out);

// ---------- reading the chain ----------
async function snapshot() {
  const RPC = 'https://optimism-rpc.publicnode.com', FACTORY = '0x1F98431c8aD98523631AE4a59f267346ea31F984', QUOTER = '0x61fFE014bA17989E743c5F6cB21bF9697530B21e';
  const FEED = 'https://deep.seer.pm/.netlify/functions/get-originality-r3-v3-markets-data'; // the market list behind deep.seer.pm
  const word = (x) => BigInt.asUintN(256, BigInt(x)).toString(16).padStart(64, '0'), low = (x) => x.toLowerCase();
  const post = async (body) => { for (let i = 0; ; i++) { try { const r = await (await fetch(RPC, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json(); if (Array.isArray(r) ? r.length === body.length && r.every((x) => x.result) : r.result) return r; throw new Error(JSON.stringify(r).slice(0, 300)); } catch (e) { if (i === 5) throw e; await new Promise((s) => setTimeout(s, 1500 * (i + 1))); } } };
  const feed = await (await fetch(FEED)).json(), list = Object.entries(feed.marketsData), info = Object.fromEntries(feed.markets.map((m) => [low(m.id), m]));
  const head = (await post({ jsonrpc: '2.0', id: 1, method: 'eth_getBlockByNumber', params: ['latest', false] })).result, block = head.number;
  const read = async (calls) => { const res = []; for (let i = 0; i < calls.length; i += 40) { const part = calls.slice(i, i + 40), r = await post(part.map(([to, data], id) => ({ jsonrpc: '2.0', id, method: 'eth_call', params: [{ to, data }, block] }))); r.sort((a, b) => a.id - b.id).forEach((x) => res.push(x.result.slice(2).match(/.{64}/g) || [])); } return res; };
  const addr = (w) => '0x' + w.slice(24), text = (w) => Buffer.from(w.slice(2).join(''), 'hex').subarray(0, Number(BigInt('0x' + w[1]))).toString();
  // the market contracts themselves: outcome 0 is DOWN, outcome 1 is UP, and a score of 0 to 100 sets the payout
  const facts = await read(list.flatMap(([, v]) => [['0xeed2a147' + word(0)], ['0xeed2a147' + word(1)], ['0x18a988a8' + word(0)], ['0x18a988a8' + word(1)], ['0xa384d6ff'], ['0xb09ad8a0']].map(([d]) => [v.id, d])));
  const pools = list.flatMap(([repo, v], i) => {
    const [n0, n1, w0, w1, lo, hi] = facts.slice(6 * i, 6 * i + 6), coin = low(info[low(v.id)].collateralToken);
    if (text(n0) !== 'DOWN' || text(n1) !== 'UP' || BigInt('0x' + lo[0]) !== 0n || BigInt('0x' + hi[0]) !== 100n * 10n ** 18n) throw new Error('unexpected market ' + repo);
    return [['up', addr(w1[0])], ['down', addr(w0[0])]].map(([side, token]) => ({ repo, market: v.id, side, coin, token, outcomeIsToken0: BigInt(token) < BigInt(coin), feed: v[side + 'Pool'] }));
  });
  const found = await read(pools.map((p) => { const [a, b] = p.outcomeIsToken0 ? [p.token, p.coin] : [p.coin, p.token]; return [FACTORY, '0x1698ee82' + word(a) + word(b) + word(100)]; }));
  pools.forEach((p, i) => { p.pool = addr(found[i][0]); p.idx = p.feed.ticks.map((t) => Number(t.tickIdx)).sort((a, b) => a - b); });
  const state = await read(pools.flatMap((p) => [[p.pool, '0x3850c7bd'], [p.pool, '0x1a686502'], ...p.idx.map((t) => [p.pool, '0xf30dba93' + word(t)])]));
  let k = 0, complete = 0;
  for (const p of pools) {
    const s = state[k++]; p.sqrtPriceX96 = BigInt('0x' + s[0]).toString(); const tick = Number(BigInt.asIntN(24, BigInt('0x' + s[1]))), L = BigInt('0x' + state[k++][0]);
    p.ticks = p.idx.map((t) => [t, BigInt.asIntN(128, BigInt('0x' + state[k++][1])).toString()]);
    const below = p.ticks.filter(([t]) => t <= tick).reduce((a, [, n]) => a + BigInt(n), 0n), all = p.ticks.reduce((a, [, n]) => a + BigInt(n), 0n);
    if (below !== L || all !== 0n) throw new Error('liquidity of ' + p.repo + ' does not add up'); complete++;
  }
  // Uniswap's own quoter has to give the same amounts as trade() for a move of 0.10 up and down in every pool
  const wei = (x) => BigInt(Math.floor(x * 1e9)) * 10n ** 9n, every = pools.flatMap((p) => { const q = pool(p); return [Math.min(0.97, q.price + 0.1), Math.max(0.03, q.price - 0.1)].map((end) => ({ p, t: trade(q, end) })); }).filter((j) => j.t.tokens);
  const quotes = await read(every.map(({ p, t }) => { const buy = t.tokens > 0; return [QUOTER, '0xc6a5026a' + word(buy ? p.coin : p.token) + word(buy ? p.token : p.coin) + word(wei(buy ? -t.coins : -t.tokens)) + word(100) + word(0)]; }));
  const worst = Math.max(...quotes.map((q, i) => Math.abs(Number(BigInt('0x' + q[0])) / 1e18 / Math.max(every[i].t.tokens, every[i].t.coins) - 1)));
  const keep = (p) => ({ pool: p.pool, outcomeIsToken0: p.outcomeIsToken0, sqrtPriceX96: p.sqrtPriceX96, ticks: p.ticks });
  return {
    block: Number(block), time: new Date(Number(head.timestamp) * 1000).toISOString().replace('.000Z', 'Z'), chain: 'Optimism', marketList: FEED,
    checks: [`all ${list.length} markets name outcome 0 DOWN and outcome 1 UP and pay by a score of 0 to 100`, `the liquidity of ${complete} of ${pools.length} pools adds up`, `${every.length} trades match Uniswap's own quoter to within ${worst < 1e-6 ? 'one part in a million' : worst}`],
    markets: list.map(([repo, v], i) => ({ repo, market: v.id, up: keep(pools[2 * i]), down: keep(pools[2 * i + 1]) })),
  };
}
