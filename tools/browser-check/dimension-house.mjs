// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

// T-099 (M-bunyan-09): the dimension house's plan shows the Living room's width dimension with its measured
// number, and it follows agent edits, with no reload and nothing re-seeded.
//
//   node tools/browser-check/dimension-house.mjs --playwright <playwright-core/index.mjs> \
//        --browser <chrome binary> [--url http://127.0.0.1:5199/]
//
// Exits 0 only when `?fixture=dimension-house` boots with no console error, the page carries exactly one
// `data-dimension-id` element reading 3803 (D-20261216-01: whole mm, halves up), moving the partition to
// x = 5000 (`core.setParams`) reads 4803, and deleting the west wall reads 'unresolved', with no dimension
// reading 0 and no stale number left on the page.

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
    'usage: dimension-house.mjs --playwright <playwright-core entry> --browser <chrome> [--url]',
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
const url = new URL('?fixture=dimension-house', base).href;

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

/**
 * An in-page expression: every `data-dimension-id` element as [id, tag, reading]. A drawn line's reading is
 * its `<text>`; an undrawable one's is its hint after 'Dimension <id>: '.
 */
const DIMENSIONS = `JSON.stringify([...document.querySelectorAll('[data-dimension-id]')].map((e) => {
  const id = e.getAttribute('data-dimension-id');
  const text = e.tagName.toLowerCase() === 'g'
    ? (e.querySelector('text')?.textContent ?? '')
    : (e.textContent ?? '').replace('Dimension ' + id + ': ', '');
  return [id, e.tagName.toLowerCase(), text];
}))`;
const read = async () => ({
  dimensions: JSON.parse(await page.evaluate(DIMENSIONS)),
  body: await page.evaluate(() => document.body.textContent),
});
/** Wait until the dimensions differ from `prev`; a timeout leaves the check to fail. */
const changes = (prev) =>
  page
    .waitForFunction(`${DIMENSIONS} !== ${JSON.stringify(prev)}`, undefined, { timeout: 60_000 })
    .catch(() => {});
const snapshot = () => page.evaluate(DIMENSIONS);

let report;
try {
  await page.goto(url);
  await page.waitForFunction(
    () =>
      window.bunyan !== undefined &&
      document.querySelectorAll('.plan-panel[data-view-kind="plan"] g.plan-dimension').length === 1,
    undefined,
    { timeout: 180_000 },
  );
  await page.waitForTimeout(1000);
  const fixture = await page.evaluate(() => ({
    walls: window.bunyan.query({ typeId: 'core.wall' }).map((e) => ({ id: e.id, name: e.name })),
  }));
  const partition = fixture.walls.find((w) => w.name === 'Partition')?.id;
  const westWall = fixture.walls.find((w) => w.name === 'Wall 4')?.id;
  const journal = () => page.evaluate(() => window.bunyan.changeFeed().length);
  const journalBefore = await journal();

  const seeded = await read();

  // Move the partition 1000 mm east, as an agent would.
  let prev = await snapshot();
  await page.evaluate(
    (id) =>
      window.bunyan.execute('core.setParams', {
        elementId: id,
        params: { start: [5000, 0], end: [5000, 8000] },
      }),
    partition,
  );
  await changes(prev);
  await page.waitForTimeout(1000);
  const moved = await read();

  // Delete the west outer wall: the dimension's first anchor is gone.
  prev = await snapshot();
  await page.evaluate(
    (id) => window.bunyan.execute('core.deleteElement', { elementId: id }),
    westWall,
  );
  await changes(prev);
  await page.waitForTimeout(1000);
  const opened = await read();
  const journalAfter = await journal();

  const reads = (state, expected) =>
    state.dimensions.length === 1 && state.dimensions[0][2] === expected;
  const onPlan = (state) =>
    state.dimensions[0]?.[1] === 'g' && state.dimensions[0][0] === seeded.dimensions[0]?.[0];
  const checks = {
    fiveWalls: fixture.walls.length === 5 && partition !== undefined && westWall !== undefined,
    seeded3803: reads(seeded, '3803') && onPlan(seeded),
    moved4803: reads(moved, '4803') && onPlan(moved),
    openedUnresolved:
      reads(opened, 'unresolved') && opened.dimensions[0][0] === seeded.dimensions[0]?.[0],
    noZero: [seeded, moved, opened].every((s) => s.dimensions.every(([, , t]) => t !== '0')),
    noStaleNumber:
      !moved.body.includes('3803') &&
      !opened.body.includes('3803') &&
      !opened.body.includes('4803'),
    twoCommandsOnly: journalAfter === journalBefore + 2,
    noReload: loads === 1,
    noConsoleErrors: consoleErrors.length === 0,
  };
  delete seeded.body;
  delete moved.body;
  delete opened.body;
  report = {
    browser: browser.version(),
    url,
    fixture,
    seeded,
    moved,
    opened,
    journal: { before: journalBefore, after: journalAfter },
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
