// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

// T-121 (M-bunyan-12): the roof house's Roof Plan draws the roof alone, the level plans draw none of it,
// the elevation draws the roof over both storeys, and the Roof Plan and elevation redraw after an agent
// raises L02, with no reload and no view re-authored.
//
//   node tools/browser-check/roof-house.mjs --playwright <playwright-core/index.mjs> \
//        --browser <chrome binary> [--url http://127.0.0.1:5199/]
//
// Exits 0 only when `?fixture=roof-house` boots with no console error; 'Roof Plan' draws the roof's
// `data-element-id` and no wall's; 'Level 00 Plan' and 'Level 01 Plan' draw no roof; the elevation panel
// draws the roof and walls of both storeys; and `core.updateContainer {id: 'L02', elevation: 6300}`
// changes the elevation's paths while the Roof Plan still draws the roof alone (roof design §5).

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
    'usage: roof-house.mjs --playwright <playwright-core entry> --browser <chrome> [--url]',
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
const url = new URL('?fixture=roof-house', base).href;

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
const key = (paths) => JSON.stringify(paths.map((p) => [p.elementId, p.d]));
const ids = (paths) => new Set(paths.map((p) => p.elementId));
const heading = () =>
  page.evaluate((s) => document.querySelector(`${s} h2`)?.textContent, PLAN_PANEL);
/** Pick the plan `label` and wait until it draws every id in `expect`; a timeout leaves the check to fail. */
const pick = async (label, expect) => {
  await page.selectOption('select.plan-picker', { label });
  await page
    .waitForFunction(
      ([s, want]) => {
        const have = new Set(
          [...document.querySelectorAll(s)].map((e) => e.getAttribute('data-element-id')),
        );
        return want.every((i) => have.has(i));
      },
      [PLAN, expect],
      { timeout: 60_000 },
    )
    .catch(() => {});
  await page.waitForTimeout(1000);
  return { heading: await heading(), paths: await drawn(PLAN) };
};
/** Wait until the paths under `selector` differ from `prev`; a timeout leaves the check to fail. */
const changes = (selector, prev) =>
  page
    .waitForFunction(
      ([s, p]) =>
        JSON.stringify(
          [...document.querySelectorAll(s)].map((e) => [
            e.getAttribute('data-element-id'),
            e.getAttribute('d'),
          ]),
        ) !== p,
      [selector, prev],
      { timeout: 60_000 },
    )
    .catch(() => {});

let report;
try {
  await page.goto(url);
  await page.waitForFunction(
    (s) =>
      window.bunyan !== undefined &&
      window.bunyan.query({ typeId: 'core.roof' }).length === 1 &&
      document.querySelectorAll(s).length > 0,
    PLAN,
    { timeout: 180_000 },
  );
  await page.waitForTimeout(1000);
  const fixture = await page.evaluate(() => {
    const on = (typeId, containerId) =>
      window.bunyan.query({ typeId, containerId }).map((e) => e.id);
    return {
      groundWalls: on('core.wall', 'L00'),
      upperWalls: on('core.wall', 'L01'),
      roof: on('core.roof', 'L02'),
    };
  });
  const walls = [...fixture.groundWalls, ...fixture.upperWalls];
  const viewEdits = () =>
    page.evaluate(() =>
      window.bunyan
        .changeFeed()
        .filter((e) => e.changes.some((c) => c.collection === 'views'))
        .map((e) => e.command),
    );
  const viewsBefore = await viewEdits();

  const elevation = await drawn(ELEVATION);
  const l00 = await pick('Level 00 Plan', fixture.groundWalls);
  const l01 = await pick('Level 01 Plan', fixture.upperWalls);
  const roofPlan = await pick('Roof Plan', fixture.roof);

  // Raise L02 by 300 mm, as an agent would; the Roof Plan is the one shown.
  await page.evaluate(() =>
    window.bunyan.execute('core.updateContainer', { id: 'L02', elevation: 6300 }),
  );
  await changes(ELEVATION, key(elevation));
  await page.waitForTimeout(1000);
  const roofPlanAfter = await drawn(PLAN);
  const elevationAfter = await drawn(ELEVATION);
  const viewsAfter = await viewEdits();

  const all = (paths, want) => want.every((i) => ids(paths).has(i));
  const none = (paths, want) => want.every((i) => !ids(paths).has(i));
  const roofAlone = (paths) =>
    paths.length > 0 && paths.every((p) => fixture.roof.includes(p.elementId));
  const checks = {
    roofHouse:
      fixture.groundWalls.length === 4 &&
      fixture.upperWalls.length === 4 &&
      fixture.roof.length === 1,
    l00Picked: l00.heading === 'Plan · Level 00 Plan',
    l00NoRoof: l00.paths.length > 0 && none(l00.paths, fixture.roof),
    l01Picked: l01.heading === 'Plan · Level 01 Plan',
    l01NoRoof: l01.paths.length > 0 && none(l01.paths, fixture.roof),
    roofPlanPicked: roofPlan.heading === 'Plan · Roof Plan',
    roofPlanDrawsRoof: all(roofPlan.paths, fixture.roof),
    roofPlanNoWall: none(roofPlan.paths, walls),
    elevationDrawsRoof: all(elevation, fixture.roof),
    elevationDrawsBothStoreys:
      fixture.groundWalls.some((w) => ids(elevation).has(w)) &&
      fixture.upperWalls.some((w) => ids(elevation).has(w)),
    roofPlanStillShown: (await heading()) === 'Plan · Roof Plan',
    roofPlanAfterRoofAlone: roofAlone(roofPlanAfter),
    elevationPathsChanged: key(elevationAfter) !== key(elevation),
    elevationAfterDrawsRoof: all(elevationAfter, fixture.roof),
    noReload: loads === 1,
    noViewReauthored:
      viewsBefore.length === 5 && JSON.stringify(viewsAfter) === JSON.stringify(viewsBefore),
    noConsoleErrors: consoleErrors.length === 0,
  };
  report = {
    browser: browser.version(),
    url,
    fixture,
    viewEdits: viewsAfter,
    paths: {
      l00: l00.paths.length,
      l01: l01.paths.length,
      roofPlan: roofPlan.paths.length,
      elevation: elevation.length,
      roofPlanAfter: roofPlanAfter.length,
      elevationAfter: elevationAfter.length,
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
