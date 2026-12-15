# Sealed file

Encrypt a file now, publish it, and let everyone open it at a date you set. The file never leaves your computer before
that. [Shutter](https://shutter.network) holds the key in pieces and releases it at the time you chose.

**Website: https://sealed-file.vercel.app** · **Tool: https://sealed-file.vercel.app/sealed-file.html**

Built so that the organiser of a prediction market can fix the results in public while the market is still trading,
without anybody being able to read them early or change them later.

## Use it

Open the [tool](https://sealed-file.vercel.app/sealed-file.html), or save `dist/sealed-file.html` and open it from your own disk. It is
one file with no outside scripts. Start with **Practice**, then repeat with **For real**.

1. Set the opening time and press **Reserve this time**. The page checks the reservation on Gnosis Chain.
2. Disconnect from the internet if you like, then choose the file.
3. Save the sealed file and publish it. Save the backup key and keep it private.

Anyone can load the sealed file under **Open** to check the opening time, and to read it afterwards.

The same from a terminal, with Node 22 or newer:

```
git clone https://github.com/alertcat/sealed-file && cd sealed-file
npm ci --ignore-scripts
node cli.mjs seal scores.csv --opens 2030-01-31T12:00Z --label "Round results"
node cli.mjs check <sealed file>.json
node cli.mjs open  <sealed file>.json
```

Add `--network chiado` to practise on the testnet. Without an API key, Shutter allows five reservations a day on Gnosis
Chain.

## Check it before you trust it

The people who wrote this may trade in the markets you run. You do not have to trust them.

- **Build it yourself.** `npm ci --ignore-scripts && npm run build` prints the SHA-256 of the page. The same source
  always gives the same file, so compare it with the file you were given. Version 0.1.0 is
  `b23c0002e3caefcc3d43a3ad2ddb7365ca2fd0539b56385e2f6aa398f33136cc`.
- **Read the code that touches your file.** It is `src/sealed-file.mjs`, under 60 lines, and it makes no network calls.
  `src/shutter.mjs` has all the network calls and never receives the file.
- **Let the browser enforce it.** The first lines of the page hold a policy that allows only its own scripts and only
  the Shutter API and two public nodes per network. Everything else is blocked.
- **Seal it offline.** After step 1 nothing needs the network.

## How it works

A random AES-256-GCM key encrypts the file, its name and padding up to a power of two, so the size gives nothing away.
Shutter's public key encrypts that AES key for one reservation, which carries the opening time. The title, the opening
time and the reservation are authenticated, and a fingerprint of the AES key is fixed in the sealed file. A changed title,
time or content therefore fails to open, and the publisher cannot produce a second key that opens to something else.

Before sealing, the page confirms three things on chain through two independent nodes: the registry holds this
reservation with this opening time, the encryption key is the one Shutter's key holders published, and how many holders
would have to work together to open it early.

## What it does not protect against

- **Key holders working together.** On Gnosis Chain there are currently 5, and any 3 could open a file early.
- **Whoever already has the original.** Sealing cannot show who saw the file before.
- **Shutter being unavailable on the day.** Shutter describes the API as early-stage, and its Gnosis deployment has been
  replaced before. Publish the backup key in that case: everyone can then open and verify the same sealed file.

## Tests

`npm test` runs offline against reservations and keys recorded on the testnet.

`evidence/gnosis-run/` has a public results file sealed and opened on Gnosis Chain with this tool, and its log. Repeat it with
`node evidence/run-gnosis.mjs`. `per-rating/` is a second test: 51 public juror ratings, each sealed and signed on its own,
opened together. The 33 averages match the published ones. That is how a future round could hide ratings from its organiser too.

Both tests use the ratings of Deep Funding's first originality round, published in
[DeepFunding/originality-r3-data](https://huggingface.co/datasets/DeepFunding/originality-r3-data) (MIT).

`public/` is the website; `node site/make.mjs` writes it from the log in `evidence/`. Its design files come from tasteskill (MIT).

## Licence

MIT. `dist/licences.txt` lists the licences of everything bundled into the page.
