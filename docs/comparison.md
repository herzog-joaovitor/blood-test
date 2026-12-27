# Blood against the usual JavaScript: full comparison

The same sales dashboard was built twice. It opens a CSV of up to three million orders and filters it. One version uses
PapaParse, the other an engine written in Blood. A third engine, in C, is the control: it shows what any compiled language
would gain, so that Blood gets credit only for what is its own.

**In short**

- Blood opened files 2.7 to 3 times as fast as the standard version, and used about a third less memory.
- Blood took 9% to 24% longer than C. Most of the gain comes from compiled WebAssembly, not from Blood.
- What Blood adds over C is safety. It stopped on every damaged value that made C and JavaScript give wrong totals.
- The Blood page is ready later on a slow connection, and its engine took two and a half times as much code.
- Blood is too young for a real product.

## What was compared

|                      | Standard                        | Blood                    | C control                    |
| -------------------- | ------------------------------- | ------------------------ | ---------------------------- |
| Reads the CSV        | PapaParse 5, row by row         | Written for this project | The Blood engine, translated |
| Runs as              | JavaScript                      | WebAssembly              | WebAssembly                  |
| Keeps numbers in     | Typed arrays                    | Slices of 32-bit numbers | Arrays of 32-bit numbers     |
| Array bounds checked | Yes, but a bad write is ignored | Yes, and it stops        | No                           |
| Overflow checked     | No                              | Yes, and it stops        | No                           |

All three follow the same plan: numbers in columns, each distinct name stored once, one pass over the rows for a filter, and
each customer name searched once. [Tests](../tests/parity.test.ts) check that Standard and Blood give identical answers, on
sample files and on random ones. The benchmark stops if any of the three disagrees.

## Speed

### Opening a file

<!-- opening -->

| Milliseconds, middle value (lowest to highest)   |            Standard |             Blood |        C control | Standard ÷ Blood | Blood ÷ C |
| ------------------------------------------------ | ------------------: | ----------------: | ---------------: | ---------------: | --------: |
| Chromium 161, 250,000 orders, 19 MB              |    228 (212 to 243) |     79 (71 to 84) |    67 (60 to 73) |             2.89 |      1.18 |
| Chromium 161, 1,000,000 orders, 77 MB            |    834 (825 to 871) |  302 (288 to 308) | 255 (245 to 274) |             2.76 |      1.18 |
| Chromium 161, 3,000,000 orders, 234 MB           | 2622 (2461 to 2693) |  932 (825 to 984) | 754 (690 to 842) |             2.81 |      1.24 |
| Chromium 161, 1,000,000 orders, 76 MB, no quotes |    910 (862 to 918) |  307 (299 to 325) | 264 (258 to 280) |             2.96 |      1.16 |
| Firefox 162, 250,000 orders, 19 MB               |    254 (242 to 259) |     90 (86 to 94) |    81 (78 to 85) |             2.82 |      1.11 |
| Firefox 162, 1,000,000 orders, 77 MB             |    952 (917 to 992) |  351 (324 to 370) | 322 (282 to 360) |             2.71 |      1.09 |
| Firefox 162, 3,000,000 orders, 234 MB            | 2733 (2694 to 2830) | 979 (969 to 1029) | 867 (857 to 953) |             2.79 |      1.13 |
| Firefox 162, 1,000,000 orders, 76 MB, no quotes  |   948 (915 to 1003) |  321 (309 to 333) | 283 (274 to 296) |             2.95 |      1.13 |

<!-- end -->

"No quotes" is a file without any quoted text. PapaParse has a faster path for those, so it gets its best case too.

### Filtering

<!-- filtering -->

| Milliseconds, Chromium                    | Standard | Blood | C control |
| ----------------------------------------- | -------: | ----: | --------: |
| 250,000 orders, no filter                 |      4.1 |   1.9 |       1.3 |
| 250,000 orders, one state                 |      1.4 |   0.6 |       0.5 |
| 250,000 orders, part of a customer name   |      2.5 |   1.8 |       1.5 |
| 1,000,000 orders, no filter               |     15.8 |   7.3 |       4.9 |
| 1,000,000 orders, one state               |      4.4 |   2.4 |       1.9 |
| 1,000,000 orders, part of a customer name |      7.5 |   4.4 |       3.6 |
| 3,000,000 orders, no filter               |     46.9 |  21.4 |      14.0 |
| 3,000,000 orders, one state               |     13.0 |   7.3 |       6.1 |
| 3,000,000 orders, part of a customer name |     21.1 |  11.1 |       8.6 |

<!-- end -->

All three feel instant. A person can't notice the difference between 3 and 8 milliseconds.

## Size, loading and memory

<!-- size -->

|                                      | Standard |  Blood | C control |
| ------------------------------------ | -------: | -----: | --------: |
| Engine, bytes                        |   23,057 | 30,609 |     7,730 |
| Engine, bytes after Brotli           |    7,701 |  8,004 |     3,249 |
| Whole page, bytes sent               |   72,215 | 72,554 |           |
| Ready on slow 4G, ms                 |    1,804 |  2,374 |           |
| Peak memory for 1,000,000 orders, MB |      302 |    193 |       192 |
| Lines of code in the engine          |      194 |    496 |           |

<!-- end -->

- **Size is a tie.** Fonts and the shared screen make up most of the page.
- **The Blood page is ready later.** The browser has to fetch one more file, the WebAssembly, after the script that asks for
  it. On a slow connection that is one more wait.
- **Memory** is the most the tab's process grew while opening the file. JavaScript turns each value into a text object
  before it becomes a number. The Blood and C engines read numbers straight from the file's bytes.

## Safety

The test changes one stored number, the state of the first order, to a value outside the list of states, as a bug elsewhere
might. It then asks for totals, and repeats this for 195 different values.

<!-- safety -->

| One damaged number      | Standard | Blood | C control |
| ----------------------- | -------: | ----: | --------: |
| Stopped                 |        0 |   195 |        83 |
| Wrong total, no warning |      195 |     0 |       112 |

<!-- end -->

- **Blood** checks each access against the length of the slice, so it stopped every time.
- **C** stopped only when the address fell outside all of the module's memory. Otherwise it wrote over something else.
- **JavaScript** ignores a write outside a typed array. Nothing else is damaged, but the total is wrong and nobody is told.

A wrong number that is still a valid state would fool all three.

The Blood engine contains no `std.Unsafe`, asks for no access to files or network, and imports nothing from the page. That
is not a proof of safety. Blood's own [security page](https://github.com/anomalyco/blood/blob/main/.github/SECURITY.md) says
that its ownership checker "still accepts some unsafe programs", and that its cryptography has not been audited. PapaParse
has had years of use in real products. The Blood engine has had none.

## Working with Blood

This is what stood out while building one small engine, not a review of the language.

- It compiled on the first try after reading the guide, and the compiler, tests and lint came in one tool.
- Checking the project took under half a second. Building the WebAssembly took about six seconds.
- `wasm-ld` has to be installed separately.
- Seven versions were released in its first week in public, so the version here is pinned to 0.0.25.
- Browsers matter as much as the language. Reading the file in one call kept the engine in the browser's slow first version.
  Reading 1 MB at a time cut the first opening from about 420 to 320 milliseconds.

## When it makes sense

- **Large files in the browser:** moving the work to WebAssembly pays. Today a mature language is the safer choice for it.
- **Files under a few megabytes:** PapaParse opens them in the blink of an eye with less than half the code.
- **Blood itself:** good for experiments. Worth another look at version 1.0.

## How it was measured

- **Machine:** Intel Core i7-13700H laptop, Linux, 27 December 2026. Other machines will give other numbers.
- **Speed:** seven runs for each engine and file, in the order A B C, B C A, C A B. Each run starts a new worker, so nothing
  is warmed up. Reported is the middle run. Filter times are the middle of five in each run.
- **Memory:** three runs at one million orders, each in a new browser, read from the operating system.
- **Loading:** seven visits with an empty cache. The server adds 562.5 ms to each request and sends 180 KB a second, like
  the "Slow 4G" setting in Chrome. The browser's own setting was not used because it does not slow files that a worker
  downloads, which first made Blood look faster than it was.
- **Data:** invented by [`sample.ts`](../shared/sample.ts), and the same every time.

**Not covered:** phones, Safari, energy use, several threads, and Blood outside the browser. The C control was built with
Clang at `-O3`, and Blood with its default release settings. Neither was tuned by hand with SIMD instructions.

To repeat it, follow [the README](../README.md#measure-it-yourself). The raw numbers are in
[`results.json`](../bench/results.json).
