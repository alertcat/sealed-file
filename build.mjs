// Builds one self-contained page: no outside scripts, styles or fonts (web/fonts holds Outfit and DM Mono, SIL OFL). The policy in its first lines lets the browser run
// only these exact scripts (by hash) and contact only the addresses in src/shutter.mjs.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
import { NETWORKS } from './src/shutter.mjs';
const dist = 'node_modules/@shutter-network/shutter-sdk/dist/';
const skipNodeBuild = { name: 'skip-node-build', setup(b) { b.onLoad({ filter: /blst-[A-Z0-9]+\.mjs$/ }, () => ({ contents: 'export default undefined' })); } };
const bundle = await build({ entryPoints: ['web/page.mjs'], bundle: true, write: false, metafile: true, format: 'iife', target: 'es2022', minify: true, legalComments: 'none', plugins: [skipNodeBuild] }), app = bundle.outputFiles[0].text;
const safe = (s) => s.replace(/<\/script/gi, '<\\/script');
const blst = safe(`var blst={wasmBinary:Uint8Array.from(atob("${readFileSync(dist + 'blst.wasm').toString('base64')}"),c=>c.charCodeAt(0))};\n${readFileSync(dist + 'blst.js', 'utf8').replace(/\r\n/g, '\n')}`);
const font = (f) => `data:font/woff2;base64,${readFileSync(`web/fonts/${f}.woff2`).toString('base64')}`;
const css = readFileSync('web/page.css', 'utf8').replace(/\r\n/g, '\n').trim().replace('%OUTFIT%', font('Outfit')).replace('%DMMONO%', font('DMMono')), hash = (s) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;
const hosts = Object.values(NETWORKS).flatMap((n) => [n.api, ...n.rpc]).map((u) => new URL(u).origin);
const csp = `default-src 'none'; script-src ${hash(blst)} ${hash(safe(app))} 'wasm-unsafe-eval'; style-src ${hash(css)}; font-src data:; connect-src ${[...new Set(hosts)].join(' ')}; base-uri 'none'; form-action 'none'`;
const fill = { CSP: csp, CSS: css, BLST: blst, APP: safe(app) };
const html = readFileSync('web/page.html', 'utf8').replace(/\r\n/g, '\n').replace(/%(CSP|CSS|BLST|APP)%/g, (_, k) => fill[k]);
mkdirSync('dist', { recursive: true }); writeFileSync('dist/sealed-file.html', html);
// The licences of everything inside that page: the bundled packages, then the BLS library and the two fonts.
const inside = [...new Set(Object.values(bundle.metafile.outputs).flatMap((o) => Object.keys(o.inputs)).map((f) => f.match(/^.*node_modules\/(@[^/]+\/)?[^/]+/)?.[0]).filter(Boolean))].sort();
const licences = [...inside.map((d) => [`${d.split('node_modules/').pop()} ${JSON.parse(readFileSync(d + '/package.json', 'utf8')).version}`, d + '/LICENSE']), ['blst (inside the Shutter SDK)', 'web/licences/blst-Apache-2.0.txt'], ['Outfit (font)', 'web/licences/Outfit-OFL.txt'], ['DM Mono (font)', 'web/licences/DM-Mono-OFL.txt']];
writeFileSync('dist/licences.txt', 'Sealed File is MIT licensed. The page also contains the work listed here.\n' + licences.map(([name, file]) => `\n${'='.repeat(80)}\n${name}\n${'='.repeat(80)}\n\n${readFileSync(file, 'utf8').replace(/\r\n/g, '\n').trim()}\n`).join(''));
console.log(`dist/sealed-file.html ${(html.length / 1024).toFixed(0)} KB, SHA-256 ${createHash('sha256').update(html).digest('hex')}\nallowed to contact: ${[...new Set(hosts)].join(', ')}`);
