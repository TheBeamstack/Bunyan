// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

// T-083: the schedule panel shows the door and window schedules of the door-window fixture and
// re-evaluates them when the model changes; `?fixture=plan-house` still boots its plan.
//
//   node tools/browser-check/schedules.mjs --playwright <playwright-core/index.mjs> \
//        --browser <chrome binary> [--url http://127.0.0.1:5199/]
//
// Exits 0 only when `?fixture=door-window-house` boots with no console error into two tables titled
// "Door schedule" (2 rows) and "Window schedule" (4 rows), widening W1 through `window.bunyan` changes
// its width cell, and `?fixture=plan-house` still draws its plan with no schedule table.

import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? fallback : process.argv[i + 1];
};
const playwright = arg('playwright');
const executablePath = arg('browser');
if (playwright === undefined || executablePath === undefined) {
  console.error(
    'usage: schedules.mjs --playwright <playwright-core entry> --browser <chrome> [--url]',
  );
  process.exit(2);
}

let server;
let base = arg('url');
if (base === undefined) {
  const webRoot = fileURLToPath(new URL('../../apps/web/', import.meta.url));
  const { createServer } = await import(createRequire(`${webRoot}package.json`).resolve('vite'));
  server = await createServer({
    root: webRoot,
    configFile: `${webRoot}vite.config.ts`,
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0 },
  });
  await server.listen();
  base = server.resolvedUrls.local[0];
}

const { chromium } = await import(playwright);
const consoleErrors = [];
const browser = await chromium.launch({ executablePath, headless: true });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
page.on('console', (m) => {
  if (m.type() === 'error') consoleErrors.push(`${m.text()} @ ${m.location().url}`);
});
page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));

const tables = () =>
  page.evaluate(() =>
    [...document.querySelectorAll('.schedule')].map((s) => ({
      title: s.querySelector('h2')?.textContent,
      headings: [...s.querySelectorAll('th')].map((th) => th.textContent),
      rows: [...s.querySelectorAll('tbody tr')].map((tr) => ({
        elementId: tr.getAttribute('data-element-id'),
        cells: [...tr.querySelectorAll('td')].map((td) => td.textContent),
      })),
      count: s.querySelector('.schedule-count')?.textContent,
    })),
  );

let report;
try {
  await page.goto(new URL('?fixture=door-window-house', base).href);
  await page.waitForFunction(
    () =>
      window.bunyan !== undefined && document.querySelectorAll('.schedule tbody tr').length === 6,
    null,
    { timeout: 180_000 },
  );
  const before = await tables();

  // Widen W1 to 1500 mm as an agent would; the panel re-evaluates with no re-authoring.
  const w1 = await page.evaluate(
    () => window.bunyan.query({ typeId: 'core.opening' }).find((o) => o.name === 'W1').id,
  );
  await page.evaluate(
    (id) => window.bunyan.execute('core.setParams', { elementId: id, params: { width: 1500 } }),
    w1,
  );
  await page
    .waitForFunction(
      (id) =>
        document.querySelector(`.schedule tr[data-element-id="${id}"] td:nth-child(2)`)
          ?.textContent === '1500',
      w1,
      { timeout: 60_000 },
    )
    .catch(() => {});
  const after = await tables();

  await page.goto(new URL('?fixture=plan-house', base).href);
  await page.waitForFunction(
    () => window.bunyan !== undefined && document.querySelectorAll('.plan-svg path').length > 0,
    null,
    { timeout: 180_000 },
  );
  const planHouse = await page.evaluate(() => ({
    paths: document.querySelectorAll('.plan-svg path').length,
    schedules: document.querySelectorAll('.schedule').length,
  }));

  const byTitle = (list, title) => list.find((t) => t.title === title);
  const w1Width = (list) =>
    byTitle(list, 'Window schedule')?.rows.find((r) => r.elementId === w1)?.cells[1];
  const checks = {
    twoTables: before.length === 2,
    doorTable: byTitle(before, 'Door schedule')?.rows.length === 2,
    windowTable: byTitle(before, 'Window schedule')?.rows.length === 4,
    countShown: byTitle(before, 'Window schedule')?.count === '4 rows',
    unitsInHeadings: byTitle(before, 'Door schedule')?.headings.includes('width (mm)'),
    reEvaluatedOnEdit: w1Width(before) === '1200' && w1Width(after) === '1500',
    planHouseUnchanged: planHouse.paths > 0 && planHouse.schedules === 0,
    noConsoleErrors: consoleErrors.length === 0,
  };
  report = {
    browser: browser.version(),
    before,
    w1Width: { before: w1Width(before), after: w1Width(after) },
    planHouse,
    consoleErrors,
    checks,
    pass: Object.values(checks).every(Boolean),
  };
} finally {
  await browser.close();
  await server?.close();
}
console.log(JSON.stringify(report, null, 2));
process.exit(report.pass ? 0 : 1);
