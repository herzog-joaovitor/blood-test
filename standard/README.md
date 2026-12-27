# Standard version

The sales dashboard as most teams would build it today: [PapaParse](https://www.papaparse.com/) reads the CSV, and typed
arrays hold the numbers.

- [`engine.ts`](engine.ts) reads the file and answers filters.
- [`worker.ts`](worker.ts) runs it away from the page, so that the page never freezes.
- [`main.ts`](main.ts) shows the dashboard. The screen itself is in [`shared`](../shared), because both versions use it.

It is meant to be a strong opponent. PapaParse runs in its row-by-row mode, the fastest of the five settings tried. Repeated
names are stored once, and a search looks at each customer once, exactly as in the Blood version.
