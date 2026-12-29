// SPDX-FileCopyrightText: 2026 Beamstack <https://beam-stack.com>
// SPDX-License-Identifier: AGPL-3.0-only

// T-125 (M-bunyan-13): Save As, a picker-free re-save and Open of a `.bnn` file in desktop Chrome, per
// `docs/design/P7_bnn_file_design.md` §5 steps 1-5 (option a plus the fallback leg).
//
//   node tools/browser-check/bnn-file.mjs --playwright <playwright-core/index.mjs> \
//        --browser <chrome binary> [--url http://127.0.0.1:5199/]
//
// Headless Chrome cannot complete either picker (design §0 M8, M9), so the picker leg stubs both with one
// OPFS handle (M10, M11) and counts their calls; the fallback leg deletes both pickers, so Save As is a real
// download saved to disk and Open is that disk file through `filechooser.setFiles` (M12). Exits 0 only when
// every check holds and no console error or pageerror fired.

import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? fallback : process.argv[i + 1];
};
const playwright = arg('playwright');
const executablePath = arg('browser');
if (playwright === undefined || executablePath === undefined) {
  console.error(
    'usage: bnn-file.mjs --playwright <playwright-core entry> --browser <chrome> [--url]',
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
const NAME = 'house';
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

const { chromium } = await import(playwright);
const consoleErrors = [];
const browser = await chromium.launch({ executablePath, headless: true });

/** A page in a fresh context, its console errors and page errors collected. */
async function freshPage(initScript, initArg) {
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  await context.addInitScript(initScript, initArg);
  const page = await context.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(`${m.text()} @ ${m.location().url}`);
  });
  page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));
  return page;
}

/** Wait for the app's agent surface and every element `valid`; returns the scene as `query()` reads it. */
async function booted(page) {
  await page.waitForFunction(
    () => {
      const all = window.bunyan?.query();
      return all !== undefined && all.length > 0 && all.every((e) => e.state === 'valid');
    },
    null,
    { timeout: 180_000 },
  );
  await page.waitForTimeout(1000);
  return scene(page);
}

/** The model through `window.bunyan`, without each element's build state, and every element's state. */
const scene = (page) =>
  page.evaluate(() => {
    const all = window.bunyan.query();
    return {
      elements: JSON.stringify(all.map(({ state: _, ...rest }) => rest)),
      count: all.length,
      valid: all.filter((e) => e.state === 'valid').length,
      journal: window.bunyan.changeFeed().length,
    };
  });

/** `window.bunyan.toBnn()`'s bytes, hashed in the page. */
const toBnn = (page) =>
  page.evaluate(async () => {
    const bytes = await window.bunyan.toBnn();
    const hash = await crypto.subtle.digest('SHA-256', bytes);
    return {
      bytes: bytes.length,
      sha256: [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join(''),
    };
  });

/**
 * Wait until four `toBnn()` calls 2 s apart agree. The idle cache exporter (D29 R4) exports one root per
 * idle slot after every commit, measured on box at one `.brep` per ~2.5 s for ~25 s after the storey house
 * boots, so a save and a later `toBnn()` differ until it has drained; settling first makes them two reads of
 * one state. A timeout leaves the comparison to fail.
 */
async function settled(page) {
  let last = await toBnn(page);
  let same = 1;
  for (const deadline = Date.now() + 180_000; same < 4 && Date.now() < deadline;) {
    await page.waitForTimeout(2000);
    const now = await toBnn(page);
    same = now.sha256 === last.sha256 ? same + 1 : 1;
    last = now;
  }
  return last;
}

/** The OPFS file the stubbed pickers hand out, hashed in the page; `bytes: 0` while it is empty. */
const opfsFile = (page) =>
  page.evaluate(async (file) => {
    const root = await navigator.storage.getDirectory();
    const handle = await root.getFileHandle(file, { create: true });
    const bytes = new Uint8Array(await (await handle.getFile()).arrayBuffer());
    const hash = await crypto.subtle.digest('SHA-256', bytes);
    return {
      bytes: bytes.length,
      sha256: [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join(''),
    };
  }, `${NAME}.bnn`);

/**
 * Wait until the OPFS file is non-empty and its hash differs from `prev` (the writable closed: OPFS swaps the
 * file in on `close()`); a timeout leaves the check to fail. Polled here, since `waitForFunction` takes a
 * pending promise for truthy.
 */
async function fileChanged(page, prev) {
  for (const deadline = Date.now() + 60_000; Date.now() < deadline;) {
    const now = await opfsFile(page);
    if (now.bytes > 0 && now.sha256 !== prev) return;
    await page.waitForTimeout(250);
  }
}

const pickerCalls = (page) =>
  page.evaluate(() => ({
    save: Number(sessionStorage.getItem('t125.savePicker') ?? 0),
    open: Number(sessionStorage.getItem('t125.openPicker') ?? 0),
  }));

const button = (page, name) => page.getByRole('button', { name, exact: true });

let report;
try {
  // ---- The picker leg: both pickers return one OPFS handle and count their calls (design §5 a). ----
  const page = await freshPage((file) => {
    const count = (key) =>
      sessionStorage.setItem(key, String(Number(sessionStorage.getItem(key) ?? 0) + 1));
    const handle = async () =>
      (await navigator.storage.getDirectory()).getFileHandle(file, { create: true });
    window.showSaveFilePicker = async () => {
      count('t125.savePicker');
      return handle();
    };
    window.showOpenFilePicker = async () => {
      count('t125.openPicker');
      return [await handle()];
    };
  }, `${NAME}.bnn`);
  await page.goto(url);
  const seeded = await booted(page);

  // 1. Save As: the picker is called once and the file's bytes are toBnn()'s.
  await page.getByRole('textbox', { name: 'Document name' }).fill(NAME);
  await settled(page);
  await button(page, 'Save As…').click();
  await fileChanged(page, (await opfsFile(page)).sha256);
  await page.waitForTimeout(500);
  const saveAs = {
    file: await opfsFile(page),
    toBnn: await toBnn(page),
    pickers: await pickerCalls(page),
  };

  // 2. Edit a wall, then Save: no picker, and the file's bytes are the new toBnn()'s.
  const edit = await page.evaluate(async () => {
    const wall = window.bunyan.query({ typeId: 'core.wall' })[0];
    // A storey-house wall takes its height from its Levels (D52): `thickness` is the param an edit sets.
    const thickness = (wall.params.thickness ?? 200) + 50;
    await window.bunyan.execute('core.setParams', { elementId: wall.id, params: { thickness } });
    return { elementId: wall.id, thickness };
  });
  await page.waitForFunction(() => window.bunyan.query().every((e) => e.state === 'valid'), null, {
    timeout: 60_000,
  });
  await settled(page);
  await button(page, 'Save').click();
  await fileChanged(page, saveAs.file.sha256);
  await page.waitForTimeout(500);
  const save = {
    file: await opfsFile(page),
    toBnn: await toBnn(page),
    pickers: await pickerCalls(page),
  };
  const saved = await scene(page);

  // 3. Open through the stubbed open picker: a reload into a model equal to the saved one, all valid.
  await Promise.all([
    page.waitForEvent('load', { timeout: 60_000 }),
    button(page, 'Open…').click(),
  ]);
  const opened = await booted(page);
  const openPickers = await pickerCalls(page);

  // 4. The fallback leg: no pickers, so Save As downloads to a real disk file and Open reads it back.
  const fallback = await freshPage(() => {
    for (const target of [window, Window.prototype]) {
      delete target.showSaveFilePicker;
      delete target.showOpenFilePicker;
    }
  });
  await fallback.goto(url);
  const fbSeeded = await booted(fallback);
  const pickersGone = await fallback.evaluate(
    () =>
      typeof window.showSaveFilePicker === 'undefined' &&
      typeof window.showOpenFilePicker === 'undefined',
  );
  await fallback.getByRole('textbox', { name: 'Document name' }).fill(NAME);
  await settled(fallback);
  const [download] = await Promise.all([
    fallback.waitForEvent('download', { timeout: 60_000 }),
    button(fallback, 'Save As…').click(),
  ]);
  const diskPath = join(mkdtempSync(join(tmpdir(), 't125-')), download.suggestedFilename());
  await download.saveAs(diskPath);
  const disk = readFileSync(diskPath);
  const fbToBnn = await toBnn(fallback);
  const [chooser] = await Promise.all([
    fallback.waitForEvent('filechooser', { timeout: 60_000 }),
    button(fallback, 'Open…').click(),
  ]);
  await Promise.all([
    fallback.waitForEvent('load', { timeout: 60_000 }),
    chooser.setFiles(diskPath),
  ]);
  const fbOpened = await booted(fallback);

  const checks = {
    saveAsPickerOnce: saveAs.pickers.save === 1,
    saveAsFileIsToBnn: saveAs.file.bytes > 0 && saveAs.file.sha256 === saveAs.toBnn.sha256,
    saveNoPicker: save.pickers.save === 1,
    saveFileChanged: save.file.sha256 !== saveAs.file.sha256,
    saveFileIsNewToBnn: save.file.bytes > 0 && save.file.sha256 === save.toBnn.sha256,
    openPickerOnce: openPickers.open === 1,
    openedEqualsSaved: opened.elements === saved.elements && opened.journal === saved.journal,
    openedEditKept: opened.elements !== seeded.elements,
    openedAllValid: opened.count > 0 && opened.valid === opened.count,
    fallbackPickersGone: pickersGone,
    fallbackDownloadName: download.suggestedFilename() === `${NAME}.bnn`,
    fallbackDiskIsToBnn: disk.length > 0 && sha256(disk) === fbToBnn.sha256,
    fallbackOpenedEqualsSaved:
      fbOpened.elements === fbSeeded.elements && fbOpened.journal === fbSeeded.journal,
    fallbackOpenedAllValid: fbOpened.count > 0 && fbOpened.valid === fbOpened.count,
    noConsoleErrors: consoleErrors.length === 0,
  };
  report = {
    browser: browser.version(),
    url,
    edit,
    saveAs,
    save,
    open: {
      pickers: openPickers,
      elements: opened.count,
      valid: opened.valid,
      journal: opened.journal,
    },
    fallback: {
      diskPath,
      disk: { bytes: disk.length, sha256: sha256(disk) },
      toBnn: fbToBnn,
      opened: { elements: fbOpened.count, valid: fbOpened.valid, journal: fbOpened.journal },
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
