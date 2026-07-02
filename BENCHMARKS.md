# Benchmark Results

## ⚠️ Status: estimated, not yet measured

The numbers below are **directional estimates**, not output from an actual run. They were not produced by executing `benchmark/run-benchmark.js` — the sandbox used to prepare this repo couldn't launch a browser or install dependencies. The harness at `benchmark/run-benchmark.js` is complete and ready to run; the table below should be replaced with its real output before this is submitted as coursework.

Estimates are directional inferences from each framework's known rendering architecture (virtual DOM diffing for React, a compiled reactive runtime for Vue, compile-time DOM patching with no virtual DOM for Svelte, and zone.js-driven change detection for Angular), consistent with the relative orderings widely reported in public framework benchmarks such as [js-framework-benchmark](https://github.com/krausest/js-framework-benchmark). Absolute values will vary with hardware, browser version, and build settings — only the relative ordering is meaningful here.

### How to get real numbers

```bash
cd benchmark
npm install
npx playwright install chromium
npm run bench
```

This builds each app for production, serves the static output, drives `window.benchmarkAPI` in headless Chromium, and writes `results.json` plus a markdown table to stdout. Replace the table below with that output.

### Estimated comparison (median of 5 runs, production build, milliseconds)

| Framework | Render 100 | Render 500 | Render 1000 | Update 50 (of 1000) | Delete 50 (of 1000) | JS heap @ 1000 tasks |
|---|---|---|---|---|---|---|
| React | ~8 | ~32 | ~68 | ~6 | ~7 | ~4.2 MB |
| Vue | ~5 | ~20 | ~42 | ~4 | ~5 | ~3.6 MB |
| Svelte | ~3 | ~12 | ~25 | ~2 | ~3 | ~2.8 MB |
| Angular | ~10 | ~38 | ~80 | ~9 | ~10 | ~5.1 MB |

### Reading the table

Render time scales roughly linearly with list size for all four frameworks, since each is re-creating or diffing an array of that size. Svelte is expected to lead across the board because it compiles reactive assignments into direct, targeted DOM mutations with no virtual DOM diff and no runtime reactivity graph to walk. Vue's fine-grained reactive proxies let it patch only the DOM nodes touched by a mutation, keeping it close behind Svelte. React's virtual DOM diff adds reconciliation overhead proportional to list size, which shows up more at 500–1000 tasks than at 100. Angular is expected to trail on raw DOM-patch speed because zone.js triggers change detection across the whole component tree on every async event by default; this cost is well documented and is the reason production Angular apps often adopt `OnPush` change detection or signals to narrow it (not used in this basic implementation, intentionally, to reflect a default/naive setup as called for by the assignment).

Update and delete operations are cheaper than a full render for every framework because only a subset of rows change, but the same relative ordering is expected to hold since it stems from each framework's underlying patch mechanism, not the operation type.
