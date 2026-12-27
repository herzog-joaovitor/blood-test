# Which language catches the bug? The results

The same small shop was written in Blood 0.0.25, Rust 1.101 and TypeScript 6 on Node.js 26. The same thirteen mistakes were
planted in each. [The rules](bugs.md) say how, and were published before the shop was written.

**In short**

- As it comes, Blood caught 11 of 13 bugs. Rust and TypeScript caught 7.
- With popular free libraries, Rust and TypeScript caught 12, and Blood stayed at 11.
- So Blood adds no ability that the others can't get. It has it from the start.
- Blood's checker is the fastest of the three, and its tests are the slowest.
- Claude needed about a sixth more money for the same work in Blood than in Rust, and solved every task in all three.

## As the language comes

The stage at which each bug is caught.

<!-- as it comes -->

| Bug                                               |           Blood |           Rust |     TypeScript | Cost of one case |
| ------------------------------------------------- | --------------: | -------------: | -------------: | ---------------: |
| 1. Two people buy the last item                   | Generated tests |      **Never** |      **Never** |          R$50.00 |
| 2. Two processor cores sell the last item at once |       **Never** |      **Never** |   Can't happen |          R$50.00 |
| 3. A payment is retried and charged twice         | Generated tests |      **Never** |      **Never** |          R$50.00 |
| 4. A refund fails and nobody notices              |         Writing |        Writing |        Running |          R$50.00 |
| 5. A discount takes the total below zero          | Generated tests |      **Never** |      **Never** |          R$30.00 |
| 6. A new payment status is forgotten              |         Writing |        Writing |        Writing |                  |
| 7. A product that no longer exists is used        |         Writing |        Writing |        Writing |                  |
| 8. A loop reads past the end of the cart          |  Everyday tests | Everyday tests |        Writing |                  |
| 9. Order number and amount are swapped            |  Everyday tests | Everyday tests | Everyday tests |                  |
| 10. A payment session stays open after an error   |         Writing |   Can't happen |      **Never** |                  |
| 11. Free shipping misses the exact limit          |       **Never** |      **Never** |      **Never** |                  |
| 12. A split refund loses a cent                   | Generated tests |      **Never** |      **Never** |           R$0.01 |
| 13. A cart is changed after it was paid for       |         Writing |        Writing | Everyday tests |                  |
| **Caught**                                        |    **11 of 13** |    **7 of 13** |    **7 of 13** |                  |

<!-- end -->

## With popular libraries

`proptest` and `loom` for Rust, `fast-check` and `typescript-eslint` for TypeScript, `verify` for Blood.

<!-- libraries -->

| Bug                                               |           Blood |            Rust |      TypeScript | Cost of one case |
| ------------------------------------------------- | --------------: | --------------: | --------------: | ---------------: |
| 1. Two people buy the last item                   | Generated tests | Generated tests | Generated tests |          R$50.00 |
| 2. Two processor cores sell the last item at once |       **Never** | Generated tests |    Can't happen |          R$50.00 |
| 3. A payment is retried and charged twice         | Generated tests | Generated tests | Generated tests |          R$50.00 |
| 4. A refund fails and nobody notices              |         Writing |         Writing |         Writing |          R$50.00 |
| 5. A discount takes the total below zero          | Generated tests | Generated tests | Generated tests |          R$30.00 |
| 6. A new payment status is forgotten              |         Writing |         Writing |         Writing |                  |
| 7. A product that no longer exists is used        |         Writing |         Writing |         Writing |                  |
| 8. A loop reads past the end of the cart          |  Everyday tests |  Everyday tests |         Writing |                  |
| 9. Order number and amount are swapped            |  Everyday tests |  Everyday tests |  Everyday tests |                  |
| 10. A payment session stays open after an error   |         Writing |    Can't happen | Generated tests |                  |
| 11. Free shipping misses the exact limit          |       **Never** |       **Never** |       **Never** |                  |
| 12. A split refund loses a cent                   | Generated tests | Generated tests | Generated tests |           R$0.01 |
| 13. A cart is changed after it was paid for       |         Writing |         Writing |  Everyday tests |                  |
| **Caught**                                        |    **11 of 13** |    **12 of 13** |    **12 of 13** |                  |

<!-- end -->

The cost is what the shop or a customer lost in one incident, from the books of the simulated bank. An empty cell means that no
version of the finished program was used to measure it, or that the loss isn't money.

## What stands out

- **Generated tests make the difference.** Bugs 1, 3, 5 and 12 were found by random values and random timing. Blood has both
  built in. In Rust and TypeScript they come from a library.
- **Blood missed bug 2.** Its simulated timing only switches between tasks where one waits, so two processor cores never
  meet. Its finished program did sell the shirt twice. Rust's `loom` tries the orders in which two threads can meet, with up to two interruptions, and found it. Rust's finished program didn't show the bug in 20,000 tries on the test computer, but on GitHub's it sold the shirt twice in round 5,824.
- **Bug 11 got past everything.** 200 random amounts out of 100,001 rarely include the exact limit.
- **Blood stops on wrong sums.** If bugs 1 and 5 had reached customers, the finished Blood program would have stopped with an
  error. Rust, as it is normally built for release, carried on: in bug 5 the total became 18,446,744,073,709,548,616 cents. One setting
  (`overflow-checks`) changes that.
- **Rust makes bug 10 impossible,** because a session closes itself. Blood refuses to compile until it is closed.
- **TypeScript makes bug 2 impossible,** because the code runs on one core.

The exact message for each catch is in [`shop/results`](../shop/results) and on the [site](https://bloodtest.joaovitor-herzog.com).

## The wait

One number in the shop is changed, and the clock runs until the tool has answered. Ten rounds, on a laptop with a 13th
generation Intel Core i7.

<!-- wait -->

| Milliseconds, middle value (lowest to highest) |               Blood |             Rust |       TypeScript |
| ---------------------------------------------- | ------------------: | ---------------: | ---------------: |
| Checker answers                                |      68 (59 to 154) | 116 (101 to 147) | 599 (588 to 694) |
| Everyday tests answer                          | 1885 (1760 to 1972) | 241 (211 to 264) | 131 (120 to 147) |
| Changed program has run                        |    554 (506 to 651) | 243 (192 to 294) |    68 (59 to 72) |

<!-- end -->

The checkers are `blood check`, `cargo check` and `tsc`. Programs are built for development, not for release. Node.js runs
TypeScript without building it, and without checking its types.

## Tokens

Claude Sonnet 5.6 got five tasks in each language, three times each: 45 sessions, each in a fresh copy of the shop.

<!-- tokens -->

| Average of one session |   Language | Sessions | Worked | Tokens written | Tokens read |  Price |
| ---------------------- | ---------: | -------: | -----: | -------------: | ----------: | -----: |
| Add a feature          |      Blood |        3 |      3 |          7,460 |     163,521 | $0.200 |
|                        |       Rust |        3 |      3 |          6,732 |     193,275 | $0.191 |
|                        | TypeScript |        3 |      3 |          6,441 |     116,208 | $0.147 |
| Write a test           |      Blood |        3 |      3 |          2,836 |     127,758 | $0.111 |
|                        |       Rust |        3 |      3 |          2,486 |     116,465 | $0.103 |
|                        | TypeScript |        3 |      3 |          2,405 |     117,985 | $0.085 |
| Fix a bug              |      Blood |        9 |      9 |          4,245 |     160,090 | $0.143 |
|                        |       Rust |        9 |      9 |          3,739 |      94,678 | $0.113 |
|                        | TypeScript |        9 |      9 |          3,137 |      82,637 | $0.094 |
| **All**                |      Blood |       15 |     15 |          4,606 |     154,310 | $0.148 |
|                        |       Rust |       15 |     15 |          4,087 |     118,755 | $0.127 |
|                        | TypeScript |       15 |     15 |          3,651 |      96,421 | $0.103 |

<!-- end -->

- Prices are at the API's rates. Tokens read include those sent again on every step, which are cheaper.
- Three sessions per task is few. Prices of the same task in the same language varied a lot, so small gaps, such as Blood
  against Rust when adding a feature, may be chance.
- Claude knows Rust and TypeScript from its training and had never seen Blood. The results can't tell how much of the gap is
  that, and how much is the language.
- At first, three sessions that wrote a test in Blood were judged as failures. The mistake was in the judge, which only ran tests
  whose names begin with "everyday". It was corrected and all 45 sessions were judged again.

### Building the shop itself

Claude Opus 5.6 also wrote the three versions, in one long session. Writing the first working version took about 18,600 tokens in
eight steps for Blood, 10,800 in one step for Rust and 8,200 for TypeScript, plus a one-line fix. This isn't a fair race: Blood came
first, so its number includes designing the shop, and the others were then translated from it.

## Predictions

| Prediction                                                    | Result                                                   |
| ------------------------------------------------------------- | -------------------------------------------------------- |
| Blood will miss bug 2                                         | Right                                                    |
| Nobody will catch bug 9 while writing                         | Right. The everyday tests did.                           |
| Bug 11 will get past all three                                | Right, even with libraries                               |
| While writing, Blood and Rust will be far ahead of TypeScript | Half right: five, four and three bugs                    |
| Blood wins as it comes, and Rust catches up with libraries    | Right. Rust and TypeScript both went one past it.        |
| `loom` will find bug 2                                        | Right                                                    |
| Blood will use the most tokens                                | Right on price and tokens written, by less than expected |

## What this can't show

- Thirteen mistakes in a small program are examples, not statistics. One author chose them and wrote all three versions.
- Careful types can prevent more of these mistakes in any of the three. Bug 9 disappears if order numbers and amounts have types
  of their own.
- Bug 8 is caught while writing in TypeScript because its checker questions every access by position, right or wrong.
- Blood changes every few days. These results are for version 0.0.25.
- Blood's own safety checks have known gaps, and its authors call it early pre-alpha.

## Run it yourself

Needs Linux, Node.js 22, Blood 0.0.25 and Rust with `clippy`.

```bash
npm install
(cd shop/blood && blood pkg fetch)
npm run bugs                  # plants every bug, about four minutes
npx tsx shop/wait.ts          # the waiting times, one minute on a quiet computer
npm run tokens                # 45 Claude sessions, about $6 at API prices, or part of a plan
npx tsx shop/tokens.ts save
npx tsx shop/tables.ts        # updates the tables above
```
