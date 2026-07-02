# Front-End Framework DOM Benchmark

A to-do list app implemented four times — React, Vue, Svelte, Angular — to compare how each framework's DOM-update strategy performs under identical CRUD operations.

## Structure

```
todo-benchmark/
├── react-todo/       Vite + React 18 (hooks/useState)
├── vue-todo/         Vite + Vue 3 (reactive() + Composition API)
├── svelte-todo/       Vite + Svelte 4 (compiled reactivity)
├── angular-todo/       Angular 17 standalone component (ngFor/ngIf + ngModel)
├── benchmark/         Playwright harness that drives all four apps and times DOM operations
├── BENCHMARKS.md      Comparison table (see status note inside — currently estimated, not yet run)
└── REPORT.md          200–300 word reflection
```

Every app implements the same feature set: add a task (name + priority), view all tasks, edit a task's name/priority inline, delete a task. Each also exposes a `window.benchmarkAPI` (`renderTasks(n)`, `updateTasks(n)`, `deleteTasks(n)`) used only by the benchmark harness — it isn't part of the normal UI.

## Running an individual app

Each app is an independent project. Pick one:

```bash
cd react-todo   && npm install && npm run dev   # http://localhost:5173
cd vue-todo     && npm install && npm run dev   # http://localhost:5174
cd svelte-todo  && npm install && npm run dev   # http://localhost:5175
cd angular-todo && npm install && npm start      # http://localhost:4200
```

## Running the benchmark

```bash
cd benchmark
npm install
npx playwright install chromium   # first time only
npm run bench
```

This builds each app for production, serves the static output, and uses headless Chromium (via Playwright) to time initial renders of 100/500/1000 tasks, updating 50 tasks, and deleting 50 tasks, plus a JS heap snapshot after rendering 1000 tasks. Results are written to `benchmark/results.json` and printed as a markdown table — paste that table into `BENCHMARKS.md` to replace the current estimates.

## Publishing to GitHub

This folder isn't a git repo yet (my sandbox couldn't run `git` when this was prepared). To submit it:

```bash
cd todo-benchmark
git init
git add .
git commit -m "Initial commit: React/Vue/Svelte/Angular to-do benchmark"
git branch -M main
git remote add origin https://github.com/<your-username>/<repo-name>.git
git push -u origin main
```

## Notes

- All four apps share the same visual styling and task model so the comparison isn't confounded by UI differences.
- The benchmark harness forces each framework to flush its pending DOM patch synchronously before timing (`flushSync` for React, `nextTick`/`tick` for Vue/Svelte, `ApplicationRef.tick()` for Angular) so all four are timed on the same basis: mutation → painted frame.
- `BENCHMARKS.md` currently contains estimated, not measured, figures — see the status note at the top of that file.
