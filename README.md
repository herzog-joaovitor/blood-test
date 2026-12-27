# Blood Test

Which programming language catches the bug? [Blood](https://github.com/anomalyco/blood), first released in December 2026,
promises to find mistakes before customers do. So the same small shop was written in Blood, Rust and TypeScript, and the same
thirteen mistakes were planted in each.

**Live site:** https://bloodtest.joaovitor-herzog.com

![One bug followed through three languages. Blood stops it in its generated tests, and in Rust and TypeScript it reaches the customers.](docs/bugs.png)

## Results

|                                           | Blood    | Rust     | TypeScript |
| ----------------------------------------- | -------- | -------- | ---------- |
| Bugs caught, as the language comes        | 11 of 13 | 7 of 13  | 7 of 13    |
| Bugs caught, with popular libraries       | 11 of 13 | 12 of 13 | 12 of 13   |
| Wait for the checker after a small change | 0.07 s   | 0.12 s   | 0.60 s     |
| Wait for the everyday tests               | 1.89 s   | 0.24 s   | 0.13 s     |
| Average price of one task done by Claude  | $0.15    | $0.13    | $0.10      |

**What it means.** Blood finds the most mistakes with nothing added, because it comes with tests that try random values and
random timing. Free libraries give Rust and TypeScript the same and slightly more. Blood is still too young for real products.
[The full results](docs/results.md) have every bug and what the test can't show. [The rules](docs/bugs.md) were published
before the shop was written.

## Speed

The first version of this project raced two identical dashboards, one with the usual JavaScript library and one in Blood. Blood
opened a million orders in 0.30 s against 0.83 s, but the same engine in C took 0.26 s, so most of the gain comes from
compiling and not from Blood. The race is still [on the site](https://bloodtest.joaovitor-herzog.com/speed/), with
[its own comparison](docs/comparison.md).

## What is where

| Folder                                   | What it is                                                                  |
| ---------------------------------------- | --------------------------------------------------------------------------- |
| [`shop`](shop)                           | The shop in three languages, the bugs, and the scripts that plant and count |
| [`home`](home)                           | The front page, built from `shop/results`                                   |
| [`speed`](speed)                         | The page with the race                                                      |
| [`standard`](standard), [`blood`](blood) | The two dashboards                                                          |
| [`compare`](compare), [`bench`](bench)   | The race, its report and its benchmark                                      |
| [`shared`](shared)                       | What the pages have in common                                               |

Everything runs on the visitor's device. The shop, its bank and its orders are invented.

## Run it

Needs Node.js 22 or later. Blood is not needed, because the compiled engine is in the repository.

```bash
npm install
npm run dev    # http://localhost:5173
```

## Tests

```bash
npm test                                      # both engines, and that they agree
npx playwright install chromium firefox       # once
npm run test:browser                          # the site on a computer and a phone
```

- Every push plants all the bugs again on GitHub and fails if one is caught at another stage than the results say.
- For the dashboards, every rule is written once and checked on both engines.
- Random files, including broken ones, must give the same result in both.
- The Blood engine has [its own tests](blood/engine/src/sales_tests.blood). GitHub builds it from source on every push.

To change the Blood engine, see [its guide](blood/README.md).

## Measure it yourself

[The results](docs/results.md#run-it-yourself) explain how to plant the bugs and count the tokens. For the speed race:

Needs Linux, Blood 0.0.25, Clang and `wasm-ld`. It takes about three minutes. Leave the computer alone meanwhile.

```bash
npm run engine && scripts/build-control.sh
npm run build
npm run benchmark                # or only a part: npm run benchmark -- memory
npx tsx bench/tables.ts          # update the tables in docs/comparison.md
```

## Deploy

Cloudflare Pages runs `npm test && npm run build` on every push to `main` and serves `dist`.

## License

[MIT](LICENSE)
