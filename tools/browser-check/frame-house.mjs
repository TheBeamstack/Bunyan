// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

// T-107 (M-bunyan-10): the frame house's floor plan draws its columns and grid lines, its beam plan its
// beams, its elevation the frame on grid A, and moving grid B moves the columns on B and B's line.
//
//   node tools/browser-check/frame-house.mjs --playwright <playwright-core/index.mjs> \
//        --browser <chrome binary> [--url http://127.0.0.1:5199/]
//
// Exits 0 only when `?fixture=frame-house` boots with no console error, the default floor plan draws
// every column's `data-element-id`, no beam's, and four grid lines named A, B, 1, 2; picking
// 'Level 01 Beam Plan' draws every beam's; the elevation panel draws columns A1, A2 and beam A1-A2; and
// `core.updateGrid` on B changes the paths of the columns on B and B's line, not those on A, with no
// reload and no view re-authored.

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
    'usage: frame-house.mjs --playwright <playwright-core entry> --browser <chrome> [--url]',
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
const url = new URL('?fixture=frame-house', base).href;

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

const PLAN_PANEL = '.plan-panel[data-view-kind="plan"]';
const PLAN = `${PLAN_PANEL} .plan-svg path`;
const ELEVATION = '.plan-panel[data-view-kind="elevation"] .plan-svg path';
const drawn = (selector) =>
  page.evaluate(
    (s) =>
      [...document.querySelectorAll(s)].map((p) => ({
        elementId: p.getAttribute('data-element-id'),
        d: p.getAttribute('d'),
      })),
    selector,
  );
/** Each grid line on the plan: its id, its name (from its bubbles) and its polyline's points. */
const gridLines = () =>
  page.evaluate((panel) => {
    const svg = document.querySelector(`${panel} .plan-svg`);
    if (svg === null) return [];
    return [...svg.querySelectorAll('polyline.plan-grid')].map((line) => {
      const id = line.getAttribute('data-grid-id');
      const names = [...svg.querySelectorAll('g.plan-grid')]
        .filter((g) => g.getAttribute('data-grid-id') === id)
        .map((g) => g.textContent);
      return { id, names, points: line.getAttribute('points') };
    });
  }, PLAN_PANEL);
const key = (paths) => JSON.stringify(paths.map((p) => p.d));
const only = (paths, id) => paths.filter((p) => p.elementId === id);
const line = (lines, id) => lines.find((l) => l.id === id)?.points;

let report;
try {
  await page.goto(url);
  await page.waitForFunction(
    (s) =>
      window.bunyan !== undefined &&
      window.bunyan.query({ typeId: 'core.linearMember' }).length === 8 &&
      document.querySelectorAll(s).length > 0,
    PLAN,
    { timeout: 180_000 },
  );
  await page.waitForTimeout(1000);
  const fixture = await page.evaluate(() => {
    const members = window.bunyan.query({ typeId: 'core.linearMember' });
    const byName = (prefix) =>
      Object.fromEntries(
        members
          .filter((e) => e.name.startsWith(prefix))
          .map((e) => [e.name.slice(prefix.length), e.id]),
      );
    return { columns: byName('Column '), beams: byName('Beam ') };
  });
  const columns = Object.values(fixture.columns);
  const beams = Object.values(fixture.beams);
  const viewEdits = () =>
    page.evaluate(() =>
      window.bunyan
        .changeFeed()
        .filter((e) => e.changes.some((c) => c.collection === 'views'))
        .map((e) => e.command),
    );
  const viewsBefore = await viewEdits();

  const floorPlan = await drawn(PLAN);
  const floorGrids = await gridLines();
  const floorHeading = await page.evaluate(
    (s) => document.querySelector(`${s} h2`)?.textContent,
    PLAN_PANEL,
  );
  const elevation = await drawn(ELEVATION);

  // Move grid B 500 mm east, as an agent would; the floor plan is still the one shown.
  await page.evaluate(() => window.bunyan.execute('core.updateGrid', { id: 'B', offset: 16500 }));
  await page
    .waitForFunction(
      ([s, i, p]) =>
        JSON.stringify(
          [...document.querySelectorAll(s)]
            .filter((e) => e.getAttribute('data-element-id') === i)
            .map((e) => e.getAttribute('d')),
        ) !== p,
      [PLAN, fixture.columns.B1, key(only(floorPlan, fixture.columns.B1))],
      { timeout: 60_000 },
    )
    .catch(() => {});
  await page.waitForTimeout(1000);
  const afterMove = await drawn(PLAN);
  const afterGrids = await gridLines();

  await page.selectOption('select.plan-picker', { label: 'Level 01 Beam Plan' });
  await page
    .waitForFunction(
      ([s, ids]) => {
        const drawnIds = new Set(
          [...document.querySelectorAll(s)].map((e) => e.getAttribute('data-element-id')),
        );
        return ids.every((i) => drawnIds.has(i));
      },
      [PLAN, beams],
      { timeout: 60_000 },
    )
    .catch(() => {});
  await page.waitForTimeout(1000);
  const beamPlan = await drawn(PLAN);
  const beamHeading = await page.evaluate(
    (s) => document.querySelector(`${s} h2`)?.textContent,
    PLAN_PANEL,
  );
  const viewsAfter = await viewEdits();

  const ids = (paths) => new Set(paths.map((p) => p.elementId));
  const moved = (id) => key(only(afterMove, id)) !== key(only(floorPlan, id));
  const checks = {
    fourColumnsFourBeams: columns.length === 4 && beams.length === 4,
    floorPlanShown: floorHeading === 'Plan · Level 00 Plan',
    floorPlanDrawsColumns: columns.every((c) => ids(floorPlan).has(c)),
    floorPlanNoBeam: beams.every((b) => !ids(floorPlan).has(b)),
    fourGridLinesNamed:
      floorGrids.length === 4 &&
      JSON.stringify(floorGrids.map((g) => g.names[0]).sort()) ===
        JSON.stringify(['1', '2', 'A', 'B']) &&
      floorGrids.every((g) => g.names.length === 2 && g.names[0] === g.names[1]),
    beamPlanPicked: beamHeading === 'Plan · Level 01 Beam Plan',
    beamPlanDrawsBeams: beams.every((b) => ids(beamPlan).has(b)),
    elevationDrawsFrameOnA: [fixture.columns.A1, fixture.columns.A2, fixture.beams['A1-A2']].every(
      (i) => ids(elevation).has(i),
    ),
    columnsOnBMoved: moved(fixture.columns.B1) && moved(fixture.columns.B2),
    columnsOnAStill: !moved(fixture.columns.A1) && !moved(fixture.columns.A2),
    gridBLineMoved: line(afterGrids, 'B') !== line(floorGrids, 'B'),
    gridALineStill: line(afterGrids, 'A') === line(floorGrids, 'A'),
    noReload: loads === 1,
    noViewReauthored:
      viewsBefore.length === 3 && JSON.stringify(viewsAfter) === JSON.stringify(viewsBefore),
    noConsoleErrors: consoleErrors.length === 0,
  };
  report = {
    browser: browser.version(),
    url,
    fixture,
    viewEdits: viewsAfter,
    grids: { before: floorGrids, after: afterGrids },
    paths: {
      floorPlan: floorPlan.length,
      afterMove: afterMove.length,
      beamPlan: beamPlan.length,
      elevation: elevation.length,
    },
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
