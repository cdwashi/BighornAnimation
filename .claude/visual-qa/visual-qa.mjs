// BighornAnimation — Visual QA harness (isolated instrument; not part of the app).
//
// Purpose: automate WO-D132 "leg 2" — render the static app, drive the seed/variant
// panel, screenshot end-of-day (21:00) states, and capture every console message at
// load and after each interaction. Produces shots/*.png + visual-qa.result.json for a
// vision-capable agent to judge against the pre-registered roster criteria.
//
// Boundary (METHODS §2/§7): this instrument judges only whether the UI *surfaces* an
// already-suite-verified difference. It never re-sources history or re-judges engine
// correctness. It is demotable-to-subject like any other probe.
//
// Usage: node visual-qa.mjs   (run from .claude/visual-qa/)

import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..', '..');
const SERVER_SCRIPT = join(REPO_ROOT, '.claude', 'static-server.mjs');
const SHOTS = join(HERE, 'shots');
const URL = 'http://localhost:4173';
const END_TICK = 18 * 60 * 2; // 2160 == 21:00 (end of day)

const TIME_RANGE = 'input[aria-label="Simulation time"]';
const SEED_SELECT = '#simulation-seed';
const RESET_BTN = 'button.reset-baseline';
const VARIANT_CHECKS = '.variant-option input[type=checkbox]';
const RAIL_METRICS = '.rail-metrics';
const CLOCK = 'time.clock';

// --- console capture ---------------------------------------------------------
const consoleLog = []; // { type, text }
function normalize(text) {
  return text.replace(/\d+/g, '#').replace(/\s+/g, ' ').trim().slice(0, 200);
}
function summarize(entries) {
  const byKey = new Map();
  for (const e of entries) {
    const key = `${e.type}::${normalize(e.text)}`;
    const hit = byKey.get(key) ?? { type: e.type, sample: e.text.slice(0, 200), count: 0 };
    hit.count += 1;
    byKey.set(key, hit);
  }
  return [...byKey.values()].sort((a, b) => b.count - a.count);
}

// --- small helpers -----------------------------------------------------------
async function startServer() {
  const proc = spawn(process.execPath, [SERVER_SCRIPT], { cwd: REPO_ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((res, rej) => {
    const to = setTimeout(() => rej(new Error('server did not start in 15s')), 15000);
    proc.stdout.on('data', (d) => { if (String(d).includes('ready')) { clearTimeout(to); res(); } });
    proc.on('error', rej);
  });
  return proc;
}

async function waitReady(page, label) {
  // rail-metrics shows "Loading terrain and reconstruction…" during a (re)run and
  // "Full day NNN ms …" once the worker posts 'ready'. That is our recompute signal.
  await page.waitForFunction(
    (sel) => {
      const el = document.querySelector(sel);
      return !!el && /Full day/.test(el.textContent || '');
    },
    RAIL_METRICS,
    { timeout: 120000 },
  );
  await page.waitForTimeout(400); // settle the rAF crossfade
}

async function waitTick(page, tick) {
  await page.waitForFunction(
    ([sel, t]) => {
      const el = document.querySelector(sel);
      return !!el && Number(el.value) === t;
    },
    [TIME_RANGE, tick],
    { timeout: 120000 },
  );
}

async function seekTo(page, tick) {
  await page.$eval(
    TIME_RANGE,
    (el, val) => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(el, String(val));
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    },
    tick,
  );
  await waitTick(page, tick);
  await page.waitForTimeout(400);
}

async function clockText(page) {
  return (await page.locator(CLOCK).textContent())?.trim() ?? '';
}

const steps = [];
async function shoot(page, name, note) {
  const before = consoleLog.length;
  const file = join(SHOTS, `${name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  steps.push({
    name,
    note,
    clock: await clockText(page),
    tick: Number(await page.$eval(TIME_RANGE, (el) => el.value)),
    screenshot: `shots/${name}.png`,
    consoleSinceStart: consoleLog.length,
    newConsoleThisStep: consoleLog.length - before,
  });
}

// --- main --------------------------------------------------------------------
let server; let browser;
try {
  await rm(SHOTS, { recursive: true, force: true });
  await mkdir(SHOTS, { recursive: true });
  server = await startServer();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  page.on('console', (m) => consoleLog.push({ type: m.type(), text: m.text() }));
  page.on('pageerror', (e) => consoleLog.push({ type: 'pageerror', text: e.message }));

  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForSelector(SEED_SELECT, { timeout: 60000 });
  await waitReady(page, 'initial');
  const loadConsoleCount = consoleLog.length;
  const loadPassiveCount = consoleLog.filter((e) => /passive event listener/i.test(e.text)).length;

  // 1. baseline at load tick
  await shoot(page, '01-baseline-load', 'Baseline (seed 18760600, no variants) at initial tick');

  // 2. baseline end-of-day
  await seekTo(page, END_TICK);
  await shoot(page, '02-baseline-2100', 'Baseline @ 21:00 — expect 5 companies destroyed: C,E,F,I,L');

  // 3. + v-mtc-crossing (checkbox 0)
  await page.locator(VARIANT_CHECKS).nth(0).check();
  await waitReady(page); await waitTick(page, END_TICK);
  await shoot(page, '03-mtc-crossing-2100', 'v-mtc-crossing @ 21:00 — expect ONLY L destroyed (4 companies survive)');

  // reset, then + v-organized-last-stand (checkbox 1)
  await page.locator(RESET_BTN).click();
  await waitReady(page); await waitTick(page, END_TICK);
  await page.locator(VARIANT_CHECKS).nth(1).check();
  await waitReady(page); await waitTick(page, END_TICK);
  await shoot(page, '04-organized-last-stand-2100', 'v-organized-last-stand @ 21:00 — expect 6 destroyed incl. co-d + lwm-band, C survives');

  // reset, then seed traversal 18760625
  await page.locator(RESET_BTN).click();
  await waitReady(page); await waitTick(page, END_TICK);
  await page.selectOption(SEED_SELECT, '18760625');
  await waitReady(page); await waitTick(page, END_TICK);
  await shoot(page, '05-seed-18760625-2100', 'Seed 18760625 @ 21:00 — another world, same battle');

  // reset to baseline and assert panel structure
  await page.locator(RESET_BTN).click();
  await waitReady(page);
  const seedDefault = await page.$eval(SEED_SELECT, (el) => el.value);
  const seedOptionCount = await page.$$eval(`${SEED_SELECT} option`, (os) => os.length);
  const checkboxCount = await page.locator(VARIANT_CHECKS).count();
  const disabledCount = await page.locator(`${VARIANT_CHECKS}:disabled`).count();
  const resetPresent = (await page.locator(RESET_BTN).count()) === 1;

  const result = {
    generatedAt: new Date().toISOString(),
    url: URL,
    headSha: 'a3d49c3 (working tree, uncommitted WO-D132 payload)',
    panel: {
      seedDefaultAfterReset: seedDefault,
      seedOptionCount,
      variantCheckboxCount: checkboxCount,
      disabledCheckboxCount: disabledCount, // expect 0 — dormant exclusions (Finding 2)
      resetPresent,
    },
    console: {
      totalMessagesAtLoad: loadConsoleCount,
      passiveListenerErrorsAtLoad: loadPassiveCount, // Finding 1 (CC saw 33)
      totalMessagesEnd: consoleLog.length,
      summary: summarize(consoleLog),
    },
    steps,
  };
  await writeFile(join(HERE, 'visual-qa.result.json'), JSON.stringify(result, null, 2));
  console.log('VISUAL-QA OK');
  console.log(`load console messages: ${loadConsoleCount}; passive-listener: ${loadPassiveCount}`);
  console.log(`panel: seedDefault=${seedDefault} options=${seedOptionCount} checkboxes=${checkboxCount} disabled=${disabledCount} reset=${resetPresent}`);
  console.log(`screenshots: ${steps.length} in shots/`);
} catch (err) {
  console.error('VISUAL-QA FAILED:', err?.stack || err);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (server) server.kill();
}
