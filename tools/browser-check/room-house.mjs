// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

// T-094 (M-bunyan-08): the room house's rooms panel and plan labels show each Space's number, name and
// measured area, and both follow agent edits, with no reload and nothing re-seeded.
//
//   node tools/browser-check/room-house.mjs --playwright <playwright-core/index.mjs> \
//        --browser <chrome binary> [--url http://127.0.0.1:5199/]
//
// Exits 0 only when `?fixture=room-house` boots with no console error, the rooms panel lists exactly
// S01 (001 Living 29.30 m²) and S02 (002 Bedroom 44.71 m²) and the plan labels each the same, moving the
// partition to x = 5000 (`core.setParams`) reads 37.00 m² for both in both places, and deleting the west
// wall reads S01 'not enclosed' in both, with no text on the page reading 0.00 m².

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
    'usage: room-house.mjs --playwright <playwright-core entry> --browser <chrome> [--url]',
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
const url = new URL('?fixture=room-house', base).href;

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

/** Each rooms-panel line and plan label, by `data-space-id`, as [number, name, area]. */
const read = () =>
  page.evaluate(() => {
    const panel = [...document.querySelectorAll('.rooms-panel li[data-space-id]')].map((li) => ({
      spaceId: li.getAttribute('data-space-id'),
      text: [
        li.querySelector('.room-number')?.textContent ?? '',
        li.querySelector('.room-name')?.textContent ?? '',
        li.querySelector('.room-area')?.textContent ?? '',
      ],
    }));
    const labels = [
      ...document.querySelectorAll('.plan-panel[data-view-kind="plan"] text.room-label'),
    ].map((t) => {
      const [head = '', area = ''] = [...t.querySelectorAll('tspan')].map((s) => s.textContent);
      const [number = '', ...name] = head.split(' ');
      return { spaceId: t.getAttribute('data-space-id'), text: [number, name.join(' '), area] };
    });
    return { panel, labels, zero: document.body.textContent.includes('0.00 m²') };
  });
/** An in-page expression: the panel lines' and plan labels' text, as one string. */
const SNAPSHOT = `JSON.stringify(['.rooms-panel li[data-space-id]', '.plan-panel[data-view-kind="plan"] text.room-label']
  .map((s) => [...document.querySelectorAll(s)].map((e) => [e.getAttribute('data-space-id'), e.textContent])))`;
const snapshot = () => page.evaluate(SNAPSHOT);
/** Wait until the snapshot differs from `prev`; a timeout leaves the check to fail. */
const changes = (prev) =>
  page
    .waitForFunction(`${SNAPSHOT} !== ${JSON.stringify(prev)}`, undefined, { timeout: 60_000 })
    .catch(() => {});

let report;
try {
  await page.goto(url);
  await page.waitForFunction(
    () =>
      window.bunyan !== undefined &&
      document.querySelectorAll('.rooms-panel li[data-space-id]').length === 2 &&
      document.querySelectorAll('.plan-panel[data-view-kind="plan"] text.room-label').length === 2,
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

  // Delete the west outer wall: S01 is no longer enclosed.
  prev = await snapshot();
  await page.evaluate(
    (id) => window.bunyan.execute('core.deleteElement', { elementId: id }),
    westWall,
  );
  await changes(prev);
  await page.waitForTimeout(1000);
  const opened = await read();
  const journalAfter = await journal();

  const exactly = (rows, expected) =>
    JSON.stringify(rows.map((r) => [r.spaceId, ...r.text])) === JSON.stringify(expected);
  const seededRows = [
    ['S01', '001', 'Living', '29.30 m²'],
    ['S02', '002', 'Bedroom', '44.71 m²'],
  ];
  const movedRows = [
    ['S01', '001', 'Living', '37.00 m²'],
    ['S02', '002', 'Bedroom', '37.00 m²'],
  ];
  const s01 = (state) => [
    state.panel.find((r) => r.spaceId === 'S01')?.text[2],
    state.labels.find((r) => r.spaceId === 'S01')?.text[2],
  ];
  const checks = {
    fiveWalls: fixture.walls.length === 5 && partition !== undefined && westWall !== undefined,
    panelSeeded: exactly(seeded.panel, seededRows),
    labelsSeeded: exactly(seeded.labels, seededRows),
    panelMoved: exactly(moved.panel, movedRows),
    labelsMoved: exactly(moved.labels, movedRows),
    s01NotEnclosed: s01(opened).every((a) => a === 'not enclosed'),
    noZeroArea: !seeded.zero && !moved.zero && !opened.zero,
    twoCommandsOnly: journalAfter === journalBefore + 2,
    noReload: loads === 1,
    noConsoleErrors: consoleErrors.length === 0,
  };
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
