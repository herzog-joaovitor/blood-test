# Which language catches the bug? The rules

Written and published before any of the shop's code, so that the list can't be bent to suit a result. Changes made later are
listed at the end, with the reason.

## The question

The same small shop engine is written in **Blood**, **Rust** and **TypeScript**. The same mistakes are then planted in each,
one at a time. For each mistake: when does somebody find out?

## The shop

It keeps stock, takes payments that can be slow or fail, applies discounts, decides on shipping and makes refunds. Money is in
whole cents. Every version has the same functions, the same rules and the same tests.

## When a bug is caught

Each bug is tried at each stage, in this order. The first that catches it counts.

1. **Writing.** The compiler, type checker or linter that comes with the language reports it.
2. **Everyday tests.** One test for each feature, with typical values and one customer at a time. They are identical in the
   three languages, and are written for the correct shop without the bugs in mind.
3. **Generated tests.** The rules below are checked with random values and random timing, 200 cases for each rule.
4. **Running.** The finished program, built for customers, stops or reports an error instead of giving a wrong result.
5. **Never.** The wrong result goes through in silence.

A mistake that the language makes impossible to write counts as **can't happen**.

The rules for generated tests:

- An item is never sold more often than it was in stock.
- An order is never charged more than once.
- A total is never below zero, and never above the price without a discount.
- The parts of a refund add up to the refund.
- A refund is recorded as done only if the money went back.
- Every payment session that was opened is closed.
- An order of R$200.00 or more ships free, and a smaller one does not.

## Two scores

- **As it comes:** only what is installed with the language. For TypeScript that is `tsc` with the settings of `tsc --init`
  and the test runner in Node.js. For Rust it is `cargo`, with `clippy`. For Blood it is `blood check`, `lint` and `test`.
- **With popular libraries:** `typescript-eslint` and `fast-check` for TypeScript, `proptest` and `loom` for Rust, and the
  `verify` package for Blood.

If a language has no tool for generated tests, it has no such stage in the first score. A programmer could write one by hand
in any of them, but the score is about what is there.

## The mistakes

Names and numbers are from the [Common Weakness Enumeration](https://cwe.mitre.org/).

| #   | Mistake                                                                             | Entry   |
| --- | ----------------------------------------------------------------------------------- | ------- |
| 1   | Two people buy the last item: the stock is checked, then the payment is awaited     | CWE-367 |
| 2   | The same, but between two processor cores, with no wait in between                  | CWE-362 |
| 3   | A payment times out and is tried again, and the customer pays twice                 | CWE-837 |
| 4   | A refund fails and nobody looks at the answer                                       | CWE-252 |
| 5   | A discount larger than the order takes the total below zero                         | CWE-191 |
| 6   | A new payment status is added, and the code that decides on shipping is not updated | CWE-478 |
| 7   | A product that no longer exists is used without checking                            | CWE-476 |
| 8   | A loop reads one line past the end of the cart                                      | CWE-125 |
| 9   | The order number and the amount are swapped in a refund                             | CWE-683 |
| 10  | A payment session stays open after an error                                         | CWE-772 |
| 11  | Shipping is free above R$200.00 instead of from R$200.00                            | CWE-193 |
| 12  | A refund split into three parts loses a cent                                        | CWE-682 |
| 13  | A cart is changed after it was paid for                                             | CWE-672 |

## Predictions

Made before writing the code. The results will be shown next to them, right or wrong.

- **Blood will miss 2,** because its random timing only switches between tasks where one waits. A trial already showed this.
- **Blood will not catch 9 while writing,** because both values are plain numbers. Neither will the others.
- **11 will get past all three,** because the exact limit is one value among many.
- **Blood and Rust will be close at the writing stage,** both far ahead of TypeScript.
- **As it comes, Blood will win,** because Rust and TypeScript bring no generated tests. **With libraries, Rust will catch
  up,** and `loom` will find number 2, which Blood can't.

## Also measured

- **The wait:** how long after a small change the programmer hears from the checker, from the tests, and has a program to run.
- **The cost:** what one incident of each uncaught bug costs in the shop's own money, taken from the program's books.

## What this can't show

One person wrote all three versions and chose the bugs. Thirteen mistakes in a small program are examples, not statistics.
Types can also be designed to prevent more of these mistakes in all three languages. The versions here are written the way
each language's own guide suggests, without special effort.

## Changes after publishing

None so far.
