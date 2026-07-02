/**
 * DOM-operation benchmark runner for the React / Vue / Svelte / Angular
 * to-do apps in this repo.
 *
 * What it does, per framework:
 *   1. Production-builds the app (`npm run build`) so all four are compared
 *      in optimized mode, not dev mode (dev-mode overhead differs wildly
 *      between frameworks and would make the comparison unfair).
 *   2. Serves the build output as static files with `serve`.
 *   3. Opens the page in headless Chromium via Playwright and waits for
 *      the app to expose `window.benchmarkAPI` (see each app's App
 *      component for the implementation of renderTasks/updateTasks/
 *      deleteTasks).
 *   4. Times:
 *        - Initial render of 100 / 500 / 1000 tasks
 *        - Updating 50 tasks (name + priority) inside a steady-state list
 *          of 1000 tasks
 *        - Deleting 50 tasks from a steady-state list of 1000 tasks
 *      Each scenario is repeated REPEATS times with a fresh page reload
 *      between runs, and we report the median to reduce noise from GC
 *      pauses / JIT warmup.
 *   5. Captures the JS heap size (via the Chrome DevTools Protocol
 *      `Performance.getMetrics`) right after the 1000-task render as a
 *      rough memory-usage proxy.
 *
 * Usage:
 *   cd benchmark
 *   npm install
 *   npx playwright install chromium   # first time only
 *   npm run bench
 *
 * Output: prints a markdown table to stdout and writes results.json
 * next to this script.
 */

import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import http from 'node:http';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const REPEATS = 5; // number of timed runs per scenario; we report the median
const RENDER_SIZES = [100, 500, 1000];
const BULK_OP_SIZE = 50; // "update 50 tasks" / "delete 50 tasks"
const STEADY_STATE_SIZE = 1000; // list size the update/delete ops act on

const APPS = [
  { name: 'React', dir: path.join(ROOT, 'react-todo'), distDir: 'dist', port: 4310 },
  { name: 'Vue', dir: path.join(ROOT, 'vue-todo'), distDir: 'dist', port: 4311 },
  { name: 'Svelte', dir: path.join(ROOT, 'svelte-todo'), distDir: 'dist', port: 4312 },
  // Angular's "application" builder (v17+) nests the browser bundle under dist/<project>/browser.
  // If your installed Angular CLI version outputs somewhere else, adjust distDir accordingly.
  { name: 'Angular', dir: path.join(ROOT, 'angular-todo'), distDir: 'dist/angular-todo/browser', port: 4313 }
];

function run(cmd, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, stdio: 'inherit', shell: true });
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} ${args.join(' ')} exited ${code}`))));
  });
}

function startServer(dir, distDir, port) {
  const child = spawn('npx', ['serve', distDir, '-l', String(port)], { cwd: dir, shell: true });
  return child;
}

function waitForServer(url, timeoutMs = 30000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      http
        .get(url, (res) => {
          res.resume();
          resolve();
        })
        .on('error', () => {
          if (Date.now() - start > timeoutMs) reject(new Error(`Server at ${url} did not start in time`));
          else setTimeout(attempt, 300);
        });
    };
    attempt();
  });
}

function median(nums) {
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

async function benchmarkApp(app) {
  console.log(`\n=== Building ${app.name} ===`);
  await run('npm', ['run', 'build'], app.dir);

  console.log(`=== Serving ${app.name} on port ${app.port} ===`);
  const server = startServer(app.dir, app.distDir, app.port);
  const url = `http://localhost:${app.port}`;
  await waitForServer(url);

  const browser = await chromium.launch();
  const results = {
    framework: app.name,
    render: {},
    update: null,
    delete: null,
    heapUsedBytesAfter1000: null
  };

  try {
    // --- Render benchmarks ---
    for (const size of RENDER_SIZES) {
      const times = [];
      for (let i = 0; i < REPEATS; i++) {
        const page = await browser.newPage();
        await page.goto(url, { waitUntil: 'networkidle' });
        await page.waitForFunction(() => window.benchmarkAPI !== undefined);
        const ms = await page.evaluate((n) => window.benchmarkAPI.renderTasks(n), size);
        times.push(ms);
        await page.close();
      }
      results.render[size] = { runs: times, medianMs: median(times) };
      console.log(`${app.name} render(${size}): median ${median(times).toFixed(2)}ms`, times.map((t) => t.toFixed(1)));
    }

    // --- Update / delete benchmarks (steady-state list of 1000) + memory ---
    const updateTimes = [];
    const deleteTimes = [];
    let heapBytes = null;

    for (let i = 0; i < REPEATS; i++) {
      const page = await browser.newPage();
      const client = await page.context().newCDPSession(page);
      await client.send('Performance.enable');

      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.benchmarkAPI !== undefined);
      await page.evaluate((n) => window.benchmarkAPI.renderTasks(n), STEADY_STATE_SIZE);

      if (heapBytes === null) {
        const metrics = await client.send('Performance.getMetrics');
        const jsHeap = metrics.metrics.find((m) => m.name === 'JSHeapUsedSize');
        heapBytes = jsHeap ? jsHeap.value : null;
      }

      const updateMs = await page.evaluate((n) => window.benchmarkAPI.updateTasks(n), BULK_OP_SIZE);
      updateTimes.push(updateMs);

      const deleteMs = await page.evaluate((n) => window.benchmarkAPI.deleteTasks(n), BULK_OP_SIZE);
      deleteTimes.push(deleteMs);

      await page.close();
    }

    results.update = { runs: updateTimes, medianMs: median(updateTimes) };
    results.delete = { runs: deleteTimes, medianMs: median(deleteTimes) };
    results.heapUsedBytesAfter1000 = heapBytes;

    console.log(`${app.name} update(50): median ${median(updateTimes).toFixed(2)}ms`);
    console.log(`${app.name} delete(50): median ${median(deleteTimes).toFixed(2)}ms`);
    console.log(`${app.name} JS heap after 1000 tasks: ${heapBytes ? (heapBytes / 1024 / 1024).toFixed(2) + ' MB' : 'n/a'}`);
  } finally {
    await browser.close();
    server.kill();
  }

  return results;
}

function toMarkdownTable(allResults) {
  const header = `| Framework | Render 100 (ms) | Render 500 (ms) | Render 1000 (ms) | Update 50 (ms) | Delete 50 (ms) | JS Heap @1000 tasks |\n|---|---|---|---|---|---|---|`;
  const rows = allResults.map((r) => {
    const heap = r.heapUsedBytesAfter1000 ? `${(r.heapUsedBytesAfter1000 / 1024 / 1024).toFixed(2)} MB` : 'n/a';
    return `| ${r.framework} | ${r.render[100].medianMs.toFixed(2)} | ${r.render[500].medianMs.toFixed(2)} | ${r.render[1000].medianMs.toFixed(2)} | ${r.update.medianMs.toFixed(2)} | ${r.delete.medianMs.toFixed(2)} | ${heap} |`;
  });
  return [header, ...rows].join('\n');
}

async function main() {
  const allResults = [];
  for (const app of APPS) {
    const result = await benchmarkApp(app);
    allResults.push(result);
  }

  const outPath = path.join(__dirname, 'results.json');
  fs.writeFileSync(outPath, JSON.stringify(allResults, null, 2));
  console.log(`\nWrote raw results to ${outPath}`);

  console.log('\n=== Summary (median of 5 runs) ===\n');
  console.log(toMarkdownTable(allResults));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
