// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

// T-116 (M-bunyan-11): the storey house's plan per level draws only its own storey, its slab plan the L01
// slab and its void, its elevation both storeys, and the elevation redraws after an agent raises L01,
// with no reload and no view re-authored.
//
//   node tools/browser-check/storey-house.mjs --playwright <playwright-core/index.mjs> \
//        --browser <chrome binary> [--url http://127.0.0.1:5199/]
//
// Exits 0 only when `?fixture=storey-house` boots with no console error; picking 'Level 00 Plan' and
// 'Level 01 Plan' in turn draws every wall and opening of that storey by `data-element-id` and none of
// the other storey's; 'Level 01 Slab Plan' draws the slab's and the void's; the elevation panel draws
// walls of both storeys; and `core.updateContainer {id: 'L01', elevation: 3300}` changes the elevation's
// paths while the Level 01 Plan draws only its storey with identical paths (design P5_step3 §5: the
// plane follows to 4500 through the same 32 curves).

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
    'usage: storey-house.mjs --playwright <playwright-core entry> --browser <chrome> [--url]',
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
const url = new URL('?fixture=storey-house', base).href;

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
      window.bunyan.query({ typeId: 'core.slabOpening' }).length === 1 &&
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
      groundOpenings: on('core.opening', 'L00'),
      upperWalls: on('core.wall', 'L01'),
      upperOpenings: on('core.opening', 'L01'),
      slab: window.bunyan.query({ typeId: 'core.slab' }).map((e) => e.id),
      stairVoid: window.bunyan.query({ typeId: 'core.slabOpening' }).map((e) => e.id),
    };
  });
  const ground = [...fixture.groundWalls, ...fixture.groundOpenings];
  const upper = [...fixture.upperWalls, ...fixture.upperOpenings];
  const ofSlab = [...fixture.slab, ...fixture.stairVoid];
  const viewEdits = () =>
    page.evaluate(() =>
      window.bunyan
        .changeFeed()
        .filter((e) => e.changes.some((c) => c.collection === 'views'))
        .map((e) => e.command),
    );
  const viewsBefore = await viewEdits();

  const elevation = await drawn(ELEVATION);
  const l00 = await pick('Level 00 Plan', ground);
  const slabPlan = await pick('Level 01 Slab Plan', ofSlab);
  const l01 = await pick('Level 01 Plan', upper);

  // Raise L01 by 300 mm, as an agent would; the Level 01 Plan is the one shown.
  await page.evaluate(() =>
    window.bunyan.execute('core.updateContainer', { id: 'L01', elevation: 3300 }),
  );
  await changes(ELEVATION, key(elevation));
  await page.waitForTimeout(1000);
  const l01After = await drawn(PLAN);
  const elevationAfter = await drawn(ELEVATION);
  const viewsAfter = await viewEdits();

  const all = (paths, want) => want.every((i) => ids(paths).has(i));
  const none = (paths, want) => want.every((i) => !ids(paths).has(i));
  const checks = {
    twoStoreys:
      fixture.groundWalls.length === 4 &&
      fixture.upperWalls.length === 4 &&
      fixture.groundOpenings.length === 1 &&
      fixture.upperOpenings.length === 2 &&
      fixture.slab.length === 1 &&
      fixture.stairVoid.length === 1,
    l00Picked: l00.heading === 'Plan · Level 00 Plan',
    l00DrawsGround: all(l00.paths, ground),
    l00NoUpper: none(l00.paths, upper),
    l01Picked: l01.heading === 'Plan · Level 01 Plan',
    l01DrawsUpper: all(l01.paths, upper),
    l01NoGround: none(l01.paths, ground),
    slabPlanPicked: slabPlan.heading === 'Plan · Level 01 Slab Plan',
    slabPlanDrawsSlabAndVoid: all(slabPlan.paths, ofSlab),
    elevationDrawsBothStoreys:
      fixture.groundWalls.some((w) => ids(elevation).has(w)) &&
      fixture.upperWalls.some((w) => ids(elevation).has(w)),
    l01StillShown: (await heading()) === 'Plan · Level 01 Plan',
    l01AfterDrawsUpper: all(l01After, upper),
    l01AfterNoGround: none(l01After, ground),
    l01PathsIdentical: key(l01After) === key(l01.paths),
    elevationPathsChanged: key(elevationAfter) !== key(elevation),
    noReload: loads === 1,
    noViewReauthored:
      viewsBefore.length === 4 && JSON.stringify(viewsAfter) === JSON.stringify(viewsBefore),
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
      slabPlan: slabPlan.paths.length,
      elevation: elevation.length,
      l01After: l01After.length,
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
