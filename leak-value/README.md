# What an early look at the results is worth

Round 3 of Deep Funding scores 98 repositories for originality. 98 public markets on Seer trade those scores before they are
known. This folder works out what one person could earn by reading all the results early. It uses public data only, and no
Round 3 score is used or guessed.

**Result at block 160882511 on Optimism (15 December 2026, 19:43 UTC): about 185 sUSDS, if every score differs from its price
by 0.10.** It is 45 at 0.05 and 845 at 0.20. The full table is in `result.txt`.

That is a small amount. The pools are shallow, and earning all of it means locking up about 5,000 sUSDS until the markets
resolve. With 1,000 sUSDS it is 116. At this size the case for sealing is trust more than money. The amount grows with the
pools: ten times the depth, ten times the amount.

## Repeat it

```
node leak-value.mjs            # from the saved snapshot: no network, nothing to install
node leak-value.mjs snapshot   # reads the chain again at the newest block first
```

## How it is worked out

- **Prices and depth** come from the 196 Uniswap pools at one block. The script stops if the liquidity of a pool does not add
  up, and it compares 392 trades with Uniswap's own quoter.
- **Direction.** UP pays the score divided by 100 and DOWN pays the rest. Each market contract says so: outcome 0 is DOWN,
  outcome 1 is UP, and the bounds are 0 and 100.
- **Unit.** One sUSDS splits into three bundle tokens, and each bundle token splits into one coin per repository. The
  [first market](https://app.seer.pm/markets/10/0x37ab5cbeee3a32289430e5d38b914ec7f580fd87) pays each bundle by how many of its repositories are evaluated, and the
  bundle markets pay every evaluated repository the same. The rule is in the
  [resolver](https://github.com/seer-pm/demo/blob/main/contracts/src/RealityProxy.sol), whose deployed code is
  [verified](https://repo.sourcify.dev/10/0xfE8bF5140F00de6F75BAFa3Ca0f4ebf2084A46B2). So when all 98 are evaluated, one coin is worth 1/98 sUSDS. With fewer, the total
  stays about the same and each single result is worth more.
- **The trade.** In each pool the reader buys what is too cheap, or splits a coin and sells what is too dear, until the price
  equals the true value. The 0.01% pool fee is included. Gas is not.

## One juror can be the leak

In Round 1, 23 of the 33 published repositories had a single rating, so one juror knew the final result before any file
existed. With the same share, that would be about 68 of 98 markets. One such result is worth about 2 sUSDS at a distance of
0.10. Sealing the final file does not change this. A second rating for every repository would.

## Limits

- The reader trades once. If others push the prices back, the reader can trade again, so the real amount can be higher.
- Every score is the same distance from its price here. Uneven distances with the same average are worth more: the last row of
  the table uses the distances of the 33 public Round 1 averages from their own mean.
- It is one block. Depth and prices change.
- The author trades in these markets.

Round 1 data: [DeepFunding/originality-r3-data](https://huggingface.co/datasets/DeepFunding/originality-r3-data), MIT.
