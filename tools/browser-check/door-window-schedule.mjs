// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

// T-084 (M-bunyan-05): the door-window house's two schedule tables count its doors and windows off the
// model and redraw after agent edits, with no reload and no schedule re-authored.
//
//   node tools/browser-check/door-window-schedule.mjs --playwright <playwright-core/index.mjs> \
//        --browser <chrome binary> [--url http://127.0.0.1:5199/]
//
// Exits 0 only when `?fixture=door-window-house` boots with no console error into a door table whose
// rows are D1, D2 and a window table whose rows are W1-W4 (by `data-element-id`), adding a window
// (`core.createElement` then `core.setClassification IfcWindow`) redraws 2 and 5 rows, reclassifying
// D2 `IfcWindow` redraws 1 and 6, and no schedule command ran after the fixture's own two.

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
    'usage: door-window-schedule.mjs --playwright <playwright-core entry> --browser <chrome> [--url]',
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
let loads = 0;
page.on('load', () => loads++);

// Row ids per table title, in drawn order.
const tables = () =>
  page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll('.schedule')].map((s) => [
        s.querySelector('h2')?.textContent,
        [...s.querySelectorAll('tbody tr')].map((tr) => tr.getAttribute('data-element-id')),
      ]),
    ),
  );
const waitForCounts = (doors, windows) =>
  page
    .waitForFunction(
      ([d, w]) => {
        const rows = (title) =>
          [...document.querySelectorAll('.schedule')]
            .find((s) => s.querySelector('h2')?.textContent === title)
            ?.querySelectorAll('tbody tr').length;
        return rows('Door schedule') === d && rows('Window schedule') === w;
      },
      [doors, windows],
      { timeout: 60_000 },
    )
    .catch(() => {});
const scheduleCommands = () =>
  page.evaluate(() =>
    window.bunyan
      .changeFeed()
      .filter((e) => e.changes.some((c) => c.collection === 'schedules'))
      .map((e) => e.command),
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
  const loadsAtBoot = loads;
  const ids = await page.evaluate(() =>
    Object.fromEntries(window.bunyan.query({ typeId: 'core.opening' }).map((o) => [o.name, o.id])),
  );
  const fixture = {
    doors: ['D1', 'D2'].map((m) => ids[m]),
    windows: ['W1', 'W2', 'W3', 'W4'].map((m) => ids[m]),
  };
  const schedulesAtBoot = await scheduleCommands();
  const before = await tables();

  // Add W5 on D2's wall as an agent would: the host face is read off W3's create in the change feed,
  // the one place the agent surface exposes a `hostRef`.
  const added = await page.evaluate(async (w3) => {
    const w3Create = window.bunyan
      .changeFeed()
      .flatMap((e) => e.changes)
      .find((c) => c.id === w3 && c.before === undefined).after;
    const edit = await window.bunyan.execute('core.createElement', {
      typeId: 'core.opening',
      name: 'W5',
      mark: 'W5',
      hostId: w3Create.hostId,
      hostRef: w3Create.hostRef,
      params: { width: 1200, height: 1200, offsetU: 8000, offsetV: 300 },
    });
    const id = edit.changes[0].id;
    await window.bunyan.execute('core.setClassification', { elementId: id, ifcClass: 'IfcWindow' });
    return id;
  }, fixture.windows[2]);
  await waitForCounts(2, 5);
  const afterAdd = await tables();

  await page.evaluate(
    (d2) =>
      window.bunyan.execute('core.setClassification', { elementId: d2, ifcClass: 'IfcWindow' }),
    fixture.doors[1],
  );
  await waitForCounts(1, 6);
  const afterReclassify = await tables();
  const schedulesAtEnd = await scheduleCommands();
  const addedState = await page.evaluate((id) => window.bunyan.get(id)?.state, added);

  const same = (a, b) =>
    a !== undefined && JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
  const checks = {
    doorRowsAreD1D2: same(before['Door schedule'], fixture.doors),
    windowRowsAreW1toW4: same(before['Window schedule'], fixture.windows),
    addedWindowCounted:
      same(afterAdd['Door schedule'], fixture.doors) &&
      same(afterAdd['Window schedule'], [...fixture.windows, added]),
    addedWindowBuilt: addedState === 'valid',
    reclassifiedD2Moved:
      same(afterReclassify['Door schedule'], [fixture.doors[0]]) &&
      same(afterReclassify['Window schedule'], [...fixture.windows, added, fixture.doors[1]]),
    noReload: loads === loadsAtBoot,
    noScheduleReAuthored:
      schedulesAtBoot.length === 2 && schedulesAtEnd.length === schedulesAtBoot.length,
    noConsoleErrors: consoleErrors.length === 0,
  };
  report = {
    browser: browser.version(),
    fixture,
    added,
    addedState,
    rows: {
      before: {
        doors: before['Door schedule']?.length,
        windows: before['Window schedule']?.length,
      },
      afterAdd: {
        doors: afterAdd['Door schedule']?.length,
        windows: afterAdd['Window schedule']?.length,
      },
      afterReclassify: {
        doors: afterReclassify['Door schedule']?.length,
        windows: afterReclassify['Window schedule']?.length,
      },
    },
    scheduleCommands: schedulesAtEnd,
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
