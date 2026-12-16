# Who can read a round's results, and when

The case: jurors rate repositories, the averages settle prediction markets, and people trade until the results are published.
Deep Funding runs such [rounds](https://shutternetwork.discourse.group/t/1010) with markets on Seer.

| Who | Today, before the results are published | With a sealed file, until it opens |
|---|---|---|
| A juror | Knows their own ratings. The only juror of a repository knows its result. | The same. |
| The organiser | Sees every rating and the averages. Nothing public would show a later change. | Still knows what they saw before sealing. A later change shows. |
| The publisher, who runs the tool | The same as the organiser. | Has the original and the backup key, so can read or leak it at any time. Cannot make the sealed file open to something else. |
| Shutter's key holders | Nothing. | [Five on Gnosis Chain](https://gnosis.blockscout.com/address/0x317e652E8Eb8b3a1D35a60355Dd3647fd2A56b66). Any three together can open the file early, without a public trace. One or two cannot. |
| Shutter's API | Nothing. | Sees the opening time, a random number and the sender's internet address. Never the title, the file or its key. |
| A trader | Cannot tell whether results exist, who has seen them, or whether they changed. | Can check the opening time on chain. Sees the title and a size rounded up to a power of two, not the content. |
| Everyone else | The same as a trader. | The same as a trader. |

After the opening time anyone can read the file and compare it with the answer that settled each market. It covers finished
results, not how ratings are collected.

## What sealing does not fix

- **What people already know.** In Round 1, [23 of 33 repositories](https://huggingface.co/datasets/DeepFunding/originality-r3-data) had one rating, so one juror knew the result first.
- **A dishonest publisher.** They can seal wrong numbers, seal several versions, or publish a file that never opens. Nobody
  can tell before the opening time.
- **The date of publication.** The file shows when its opening time was reserved, not when it was published.
- **A late or missing key.** Shutter calls the API early-stage. On its test network, reservations kept working from 7 to 11
  December while [no keys came out](https://shutternetwork.discourse.group/t/1093/2). On Gnosis Chain it reports 1,437 of 1,437 test rounds opened within 15 seconds. The
  backup key covers a failure, if the publisher releases it.
- **Distant dates.** Gnosis Chain is [preparing to become a rollup](https://shutternetwork.discourse.group/t/1049), and Shutter has closed its mempool there. Seal for weeks,
  not years.
- **Unknown bugs.** This code is not audited, and it relies on version 0.0.2 of Shutter's SDK.

## What lowers the risk most

1. At least two ratings for every repository.
2. Seal the file as soon as the averages are final, offline. Publish it the same day, in a place named beforehand. Treat a
   second sealed file for the same round as a warning.
3. Give the backup key to a second person who is not part of the round.
4. Jurors and organisers do not trade in markets whose answer they can know, and the rule is public.
5. Next: seal each rating on the juror's own computer, so the organiser cannot read it either.
   [Tested](https://github.com/alertcat/sealed-file/tree/main/per-rating) with 51 public ratings on Gnosis Chain.

What is at stake today: about 185 sUSDS if every result differs from its price by 0.10
([calculation](https://github.com/alertcat/sealed-file/tree/main/leak-value)). The author trades in these markets.
