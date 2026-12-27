# Blood Test

The same sales dashboard, built twice: once with the usual JavaScript library, and once in
[Blood](https://github.com/anomalyco/blood), a programming language first released in December 2026. Both open the same
large file, side by side, and give the same answers.

**Live site:** https://bloodtest.joaovitor-herzog.com

![Both versions opening the same file. Blood has finished and shows its dashboard while the standard version is still reading.](docs/race.png)

## Results

Opening one million orders (77 MB) in Chromium:

|                             | Standard | Blood  | C, for reference |
| --------------------------- | -------- | ------ | ---------------- |
| Time to open                | 0.83 s   | 0.30 s | 0.26 s           |
| Peak memory                 | 302 MB   | 193 MB | 192 MB           |
| Engine download, compressed | 7.7 KB   | 8.0 KB | 3.2 KB           |
| Page ready on slow 4G       | 1.8 s    | 2.4 s  |                  |
| Damaged memory noticed      | 0 of 195 | 195    | 83               |

**What it means.** Most of the speed comes from WebAssembly, not from Blood: the same engine in C is
faster still. What
Blood adds is safety, because it stops where C and JavaScript give a wrong total without a warning. It is still too young for
real products. [The full comparison](docs/comparison.md) has every measurement, the method and what was left out.

## The two projects

| Folder                 | What it is                                                |
| ---------------------- | --------------------------------------------------------- |
| [`standard`](standard) | The dashboard with PapaParse                              |
| [`blood`](blood)       | The dashboard with an engine written in Blood             |
| [`shared`](shared)     | The screen, the sample file and what an engine must offer |
| [`compare`](compare)   | The page that races them and shows the results            |
| [`bench`](bench)       | The benchmark, and the C engine used as a control         |

The orders are invented on the visitor's device. Nothing is uploaded, and there is no server.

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

- Every rule is written once and checked on both engines.
- Random files, including broken ones, must give the same result in both.
- The Blood engine has [its own tests](blood/engine/src/sales_tests.blood). GitHub builds it from source on every push.

To change the Blood engine, see [its guide](blood/README.md).

## Measure it yourself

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
