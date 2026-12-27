# Blood version

The same dashboard with its engine written in [Blood](https://github.com/anomalyco/blood) and compiled to WebAssembly.

- [`engine/src/sales.blood`](engine/src/sales.blood) reads the file and answers filters.
- [`engine/src/sales_tests.blood`](engine/src/sales_tests.blood) tests it with Blood's own test runner.
- [`engine.ts`](engine.ts) lends memory to the engine and reads the answers back.
- `sales.wasm` is the compiled engine. It is in the repository so that the site builds without Blood.

## How it works

The page owns all the memory and lends pieces of it to Blood as slices, such as `mut [u32]`. A slice carries its length, so
Blood checks every access. The engine keeps nothing between calls and contains no `std.Unsafe`.

The file is read 1 MB per call. Browsers first run WebAssembly in a quick, rough version and swap in the fast one between
calls, so a single long call would stay slow until the end. Reading in pieces made the first opening about a quarter faster.

## Change the engine

You need Blood 0.0.25, Clang and `wasm-ld` (the `lld` package on most systems).

```bash
cd blood/engine
blood test            # run the engine's tests
blood lint
cd ../..
npm run engine        # compile to blood/sales.wasm
npm test              # check it against the standard version
```

Blood changes often and promises no compatibility before 1.0, so the version is pinned.
