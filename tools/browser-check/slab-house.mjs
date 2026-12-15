// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

// T-089 (M-bunyan-07): the slab house's slab plan draws the slab and its stair void, the elevation draws
// the slab, and both redraw after agent edits, with no reload and no view re-authored.
//
//   node tools/browser-check/slab-house.mjs --playwright <playwright-core/index.mjs> \
//        --browser <chrome binary> [--url http://127.0.0.1:5199/]
//
// Exits 0 only when `?fixture=slab-house` boots with no console error, the default floor plan draws no
// slab path, picking 'Level 00 Slab Plan' draws paths carrying the slab's and the void's
// `data-element-id` and no wall's, the elevation panel draws the slab, moving the void (`core.setParams`
// `at`) changes the void's paths, and moving a slab boundary vertex changes the slab's outline paths.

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
    'usage: slab-house.mjs --playwright <playwright-core entry> --browser <chrome> [--url]',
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
const url = new URL('?fixture=slab-house', base).href;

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

const PLAN = '.plan-panel[data-view-kind="plan"] .plan-svg path';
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
const key = (paths) => JSON.stringify(paths.map((p) => p.d));
const only = (paths, id) => paths.filter((p) => p.elementId === id);
/** Wait until the plan panel's paths for `id` differ from `prev`; a timeout leaves the check to fail. */
const planChanges = (id, prev) =>
  page
    .waitForFunction(
      ([s, i, p]) =>
        JSON.stringify(
          [...document.querySelectorAll(s)]
            .filter((e) => e.getAttribute('data-element-id') === i)
            .map((e) => e.getAttribute('d')),
        ) !== p,
      [PLAN, id, prev],
      { timeout: 60_000 },
    )
    .catch(() => {});

let report;
try {
  await page.goto(url);
  await page.waitForFunction(
    (s) =>
      window.bunyan !== undefined &&
      window.bunyan.query({ typeId: 'core.slabOpening' }).length === 1 &&
      document.querySelectorAll(s).length > 0,
    PLAN,
    { timeout: 180_000 },
  );
  await page.waitForTimeout(1000);
  const fixture = await page.evaluate(() => ({
    slab: window.bunyan.query({ typeId: 'core.slab' }).map((e) => e.id),
    opening: window.bunyan.query({ typeId: 'core.slabOpening' }).map((e) => e.id),
    walls: window.bunyan.query({ typeId: 'core.wall' }).map((e) => e.id),
  }));
  const slab = fixture.slab[0];
  const opening = fixture.opening[0];
  // The commands that touched a view, in journal order: the fixture's three, and none after them.
  const viewEdits = () =>
    page.evaluate(() =>
      window.bunyan
        .changeFeed()
        .filter((e) => e.changes.some((c) => c.collection === 'views'))
        .map((e) => e.command),
    );
  const viewsBefore = await viewEdits();

  const floorPlan = await drawn(PLAN);
  const elevation = await drawn(ELEVATION);

  await page.selectOption('select.plan-picker', { label: 'Level 00 Slab Plan' });
  await page
    .waitForFunction(
      ([s, i]) =>
        [...document.querySelectorAll(s)].some((e) => e.getAttribute('data-element-id') === i),
      [PLAN, slab],
      { timeout: 60_000 },
    )
    .catch(() => {});
  await page.waitForTimeout(1000);
  const slabPlan = await drawn(PLAN);
  const planHeading = await page.evaluate(
    () => document.querySelector('.plan-panel[data-view-kind="plan"] h2')?.textContent,
  );

  // Move the stair void 500 mm east and 300 mm north, as an agent would.
  await page.evaluate(
    (id) =>
      window.bunyan.execute('core.setParams', { elementId: id, params: { at: [17500, 14800] } }),
    opening,
  );
  await planChanges(opening, key(only(slabPlan, opening)));
  await page.waitForTimeout(1000);
  const afterVoid = await drawn(PLAN);

  // Move the north-east boundary vertex out to (21000, 19000).
  await page.evaluate(
    (id) =>
      window.bunyan.execute('core.setParams', {
        elementId: id,
        params: {
          boundary: [
            [10000, 10000],
            [20000, 10000],
            [21000, 19000],
            [10000, 18000],
          ],
        },
      }),
    slab,
  );
  await planChanges(slab, key(only(afterVoid, slab)));
  await page.waitForTimeout(1000);
  const afterVertex = await drawn(PLAN);
  const viewsAfter = await viewEdits();

  const ids = (paths) => new Set(paths.map((p) => p.elementId));
  const checks = {
    oneSlabOneVoidFourWalls:
      fixture.slab.length === 1 && fixture.opening.length === 1 && fixture.walls.length === 4,
    floorPlanDrawsWalls: fixture.walls.every((w) => ids(floorPlan).has(w)),
    floorPlanNoSlab: only(floorPlan, slab).length === 0,
    slabPlanPicked: planHeading === 'Plan · Level 00 Slab Plan',
    slabPlanDrawsSlab: only(slabPlan, slab).length > 0,
    slabPlanDrawsVoid: only(slabPlan, opening).length > 0,
    slabPlanNoWall: fixture.walls.every((w) => !ids(slabPlan).has(w)),
    elevationDrawsSlab: only(elevation, slab).length > 0,
    voidPathsMoved: key(only(afterVoid, opening)) !== key(only(slabPlan, opening)),
    slabOutlineMoved: key(only(afterVertex, slab)) !== key(only(afterVoid, slab)),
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
    paths: {
      floorPlan: floorPlan.length,
      elevation: elevation.length,
      elevationSlab: only(elevation, slab).length,
      slabPlanSlab: only(slabPlan, slab).length,
      slabPlanVoid: only(slabPlan, opening).length,
      afterVoidVoid: only(afterVoid, opening).length,
      afterVertexSlab: only(afterVertex, slab).length,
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
