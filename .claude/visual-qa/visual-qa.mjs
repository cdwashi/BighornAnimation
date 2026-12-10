// BighornAnimation — Visual QA harness (isolated instrument; not part of the app).
//
// Purpose: automate the WO-D132 "leg 2" visual surface AND gate WO-D133 §3(c).
// Renders the static app, drives the seed/variant panel, screenshots end-of-day
// (21:00) states, captures every console message, and runs HARD per-criterion
// acceptance checks (occlusion, panel-control reachability, Legend reachability,
// destroyed-roster id-set, load console errors). Exits non-zero if any binding
// criterion fails. Produces shots/*.png + visual-qa.result.json for a
// vision-capable adjudicator to cross-check against the screenshots.
//
// Boundary (METHODS §2/§7): this instrument judges only whether the UI *surfaces*
// an already-suite-verified difference. It never re-sources history or re-judges
// engine correctness. It is demotable-to-subject like any other probe.
//
// Usage: node visual-qa.mjs   (run from .claude/visual-qa/)

import { chromium } from 'playwright';
import { spawn, execSync } from 'node:child_process';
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
const ROSTER = '.destroyed-roster';

// Pre-registered HEADLESS measured destroyed-unit sets at 21:00 (WO-D132
// adjudication, reproduced engine-direct at seed 18760600). The readout reuses
// the map's own predicate (unitMarkerTreatment -> endState === 'DESTROYED').
// PARITY: the browser sim matches headless for baseline (5) and mtc (1) exactly.
// DIVERGENCE (routed to WO-D134): for v-organized-last-stand the browser shows 5
// (co-d ALIVE) vs headless 6 (co-d dead). CAUSE UNCONFIRMED — an initial terrain
// guess was refuted (public/terrain == data/terrain byte-identical; same
// movement-cost-core feeds both); open rival = the worker's run->save->load
// ({useKeyframes}) round-trip in app/sim-worker.ts (engine/save-load, not terrain).
// So F2 binds baseline+mtc to headless and binds the legibility invariants;
// last-stand-vs-headless is REPORTED, not binding.
const EXPECT = {
  baseline: ['co-c', 'co-e', 'co-f', 'co-i', 'co-l'],
  mtc: ['co-l'],
  laststand: ['co-d', 'co-e', 'co-f', 'co-i', 'co-l', 'lwm-band'], // headless reference (WO-D134)
};
const sortedEq = (a, b) => a.length === b.length && [...a].sort().join(',') === [...b].sort().join(',');

const MAP_TOOLS = ['Reset view', 'Falls', 'Legend'];
const VIEWPORTS = [{ w: 1600, h: 1000 }, { w: 1280, h: 800 }];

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

// --- criteria ----------------------------------------------------------------
const criteria = []; // { id, binding, pass, detail }
function record(id, binding, pass, detail) {
  criteria.push({ id, binding, pass: !!pass, detail });
}

function headInfo() {
  try {
    const sha = execSync('git rev-parse --short HEAD', { cwd: REPO_ROOT }).toString().trim();
    const dirty = execSync('git status --porcelain', { cwd: REPO_ROOT }).toString().trim().length > 0;
    return `${sha} (${dirty ? 'dirty working tree' : 'clean'})`;
  } catch { return 'unknown'; }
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

async function waitReady(page) {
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
    name, note,
    clock: await clockText(page),
    tick: Number(await page.$eval(TIME_RANGE, (el) => el.value)),
    screenshot: `shots/${name}.png`,
    consoleSinceStart: consoleLog.length,
    newConsoleThisStep: consoleLog.length - before,
  });
}

// Is the centre of each named .map-tools button hit-testable, or covered by
// .parameters-panel? Uses button.contains(elementFromPoint(centre)).
async function mapToolHits(page) {
  return page.evaluate((labels) => {
    const tools = document.querySelector('.map-tools');
    if (!tools) return labels.map((label) => ({ label, present: false, reachable: false, reason: 'no .map-tools' }));
    return labels.map((label) => {
      const btn = [...tools.querySelectorAll('button')]
        .find((b) => (b.textContent || '').trim().toLowerCase().startsWith(label.toLowerCase()));
      if (!btn) return { label, present: false, reachable: false, reason: 'button not found' };
      const r = btn.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return { label, present: true, reachable: false, reason: 'zero-size' };
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const top = document.elementFromPoint(cx, cy);
      const reachable = !!top && (btn === top || btn.contains(top));
      const occludedByPanel = !!(top && top.closest && top.closest('.parameters-panel'));
      return { label, present: true, reachable, occludedByPanel };
    });
  }, MAP_TOOLS);
}

// Reverse check: the panel's own controls must stay hit-testable (a z-index flip
// that buries the panel must not pass).
async function panelHits(page) {
  return page.evaluate((sel) => {
    const out = [];
    const hit = (el, name) => {
      if (!el) { out.push({ name, present: false, reachable: false }); return; }
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) { out.push({ name, present: true, reachable: false, reason: 'zero-size' }); return; }
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const top = document.elementFromPoint(cx, cy);
      const reachable = !!top && (el === top || el.contains(top) || top.contains(el));
      out.push({ name, present: true, reachable });
    };
    hit(document.querySelector(sel.seed), 'seed');
    const boxes = [...document.querySelectorAll(sel.checks)];
    boxes.forEach((b, i) => hit(b, `variant-${i}`));
    hit(document.querySelector(sel.reset), 'reset');
    return { controls: out, checkboxCount: boxes.length };
  }, { seed: SEED_SELECT, checks: VARIANT_CHECKS, reset: RESET_BTN });
}

async function readRoster(page) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return { present: false };
    const idsAttr = el.getAttribute('data-destroyed-ids') || '';
    const ids = idsAttr.split(',').map((s) => s.trim()).filter(Boolean);
    const countAttr = el.getAttribute('data-destroyed-count');
    return {
      present: true,
      ids,
      count: countAttr === null ? null : Number(countAttr),
      text: (el.textContent || '').trim().slice(0, 240),
    };
  }, ROSTER);
}

// --- main --------------------------------------------------------------------
let server; let browser;
try {
  await rm(SHOTS, { recursive: true, force: true });
  await mkdir(SHOTS, { recursive: true });
  server = await startServer();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: VIEWPORTS[0].w, height: VIEWPORTS[0].h } });
  page.on('console', (m) => consoleLog.push({ type: m.type(), text: m.text() }));
  page.on('pageerror', (e) => consoleLog.push({ type: 'pageerror', text: e.message }));

  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForSelector(SEED_SELECT, { timeout: 60000 });
  await waitReady(page);
  const loadConsoleCount = consoleLog.length;
  const loadErrorCount = consoleLog.filter((e) => e.type === 'error' || e.type === 'pageerror').length;
  const loadPassiveCount = consoleLog.filter((e) => /passive event listener/i.test(e.text)).length;

  // 1. baseline at load tick
  await shoot(page, '01-baseline-load', 'Baseline (seed 18760600, no variants) at initial tick');

  // --- F1 occlusion + reverse reachability, across viewports -----------------
  const occlusion = [];
  for (const vp of VIEWPORTS) {
    if (vp.w !== VIEWPORTS[0].w || vp.h !== VIEWPORTS[0].h) {
      await page.setViewportSize({ width: vp.w, height: vp.h });
      await page.waitForTimeout(250);
    }
    const tools = await mapToolHits(page);
    const panel = await panelHits(page);
    occlusion.push({ viewport: `${vp.w}x${vp.h}`, mapTools: tools, panel });
  }
  // restore primary viewport
  await page.setViewportSize({ width: VIEWPORTS[0].w, height: VIEWPORTS[0].h });
  await page.waitForTimeout(250);

  const allToolsReachable = occlusion.every((o) => o.mapTools.every((t) => t.present && t.reachable && !t.occludedByPanel));
  const allPanelReachable = occlusion.every((o) => o.panel.controls.every((c) => c.present && c.reachable));
  record('F1a-map-tools-reachable', true, allToolsReachable,
    occlusion.map((o) => `${o.viewport}: ${o.mapTools.map((t) => `${t.label}=${t.reachable && !t.occludedByPanel ? 'ok' : (t.occludedByPanel ? 'OCCLUDED' : 'unreachable')}`).join(', ')}`).join(' | '));
  record('F1b-panel-controls-reachable', true, allPanelReachable,
    occlusion.map((o) => `${o.viewport}: ${o.panel.controls.filter((c) => !(c.present && c.reachable)).map((c) => c.name).join(',') || 'all ok'}`).join(' | '));

  // Legend reachability via a real (non-forced) click
  let legendClickable = false; let legendVisible = false;
  try {
    await page.locator('.map-tools button', { hasText: 'Legend' }).click({ timeout: 4000 });
    legendClickable = true;
    legendVisible = await page.locator('.map-legend').isVisible();
    await page.locator('.map-tools button', { hasText: 'Legend' }).click({ timeout: 4000 }).catch(() => {});
  } catch { legendClickable = false; }
  record('F1c-legend-reachable', true, legendClickable && legendVisible,
    `clickable=${legendClickable} legendVisible=${legendVisible}`);

  // --- F2 destroyed-roster id-set across states ------------------------------
  const rosters = {};
  await seekTo(page, END_TICK);
  await shoot(page, '02-baseline-2100', 'Baseline @ 21:00 — expect destroyed co-c,e,f,i,l (5)');
  rosters.baseline = await readRoster(page);

  await page.locator(VARIANT_CHECKS).nth(0).check();
  await waitReady(page); await waitTick(page, END_TICK);
  await shoot(page, '03-mtc-crossing-2100', 'v-mtc-crossing @ 21:00 — expect destroyed co-l only (1)');
  rosters.mtc = await readRoster(page);

  await page.locator(RESET_BTN).click();
  await waitReady(page); await waitTick(page, END_TICK);
  await page.locator(VARIANT_CHECKS).nth(1).check();
  await waitReady(page); await waitTick(page, END_TICK);
  await shoot(page, '04-organized-last-stand-2100', 'v-organized-last-stand @ 21:00 — expect destroyed co-d,e,f,i,l,lwm-band (6); co-c survives');
  rosters.laststand = await readRoster(page);

  await page.locator(RESET_BTN).click();
  await waitReady(page); await waitTick(page, END_TICK);
  await page.selectOption(SEED_SELECT, '18760625');
  await waitReady(page); await waitTick(page, END_TICK);
  await shoot(page, '05-seed-18760625-2100', 'Seed 18760625 @ 21:00 — another world, same battle');

  const rosterPresent = rosters.baseline?.present && rosters.mtc?.present && rosters.laststand?.present;
  // Parity anchors: the UI reproduces the headless measured world where fidelity matches.
  const parityOk = rosterPresent
    && sortedEq(rosters.baseline.ids, EXPECT.baseline) && rosters.baseline.count === 5
    && sortedEq(rosters.mtc.ids, EXPECT.mtc) && rosters.mtc.count === 1;
  // Legibility invariants (the F2 goal — the UI surfaces its OWN sim's rosters legibly):
  const countFalls = rosterPresent && rosters.baseline.count > rosters.mtc.count; // destroyed FALLS when the crossing variant helps
  const variantsDistinct = rosterPresent
    && !sortedEq(rosters.laststand.ids, rosters.baseline.ids)
    && !sortedEq(rosters.mtc.ids, rosters.baseline.ids)
    && !sortedEq(rosters.laststand.ids, rosters.mtc.ids)
    && rosters.laststand.count > 0;
  record('F2-roster-present', true, rosterPresent,
    `baseline=${rosters.baseline?.present} mtc=${rosters.mtc?.present} laststand=${rosters.laststand?.present}`);
  record('F2-parity-baseline-mtc', true, parityOk,
    `baseline=[${rosters.baseline?.ids}](${rosters.baseline?.count}) mtc=[${rosters.mtc?.ids}](${rosters.mtc?.count}) — must equal headless`);
  record('F2-legibility-count-falls', true, countFalls,
    `baseline ${rosters.baseline?.count} > mtc ${rosters.mtc?.count}`);
  record('F2-variants-distinct', true, variantsDistinct,
    `laststand=[${rosters.laststand?.ids}] distinct from baseline & mtc`);
  // DOCUMENTED divergence — reported, NOT binding (WO-D134 browser core-terrain fidelity):
  record('F2-laststand-vs-headless (WO-D134)', false,
    sortedEq(rosters.laststand?.ids ?? [], EXPECT.laststand),
    `UI=[${rosters.laststand?.ids}](${rosters.laststand?.count}) headless=[${EXPECT.laststand}](6) — UI/headless divergence on co-d; cause UNCONFIRMED, see WO-D134`);

  // --- console at load -------------------------------------------------------
  record('C-zero-load-errors', true, loadErrorCount === 0, `error/pageerror at load = ${loadErrorCount}`);

  // --- T3 (optional, reported only): passive-listener on wheel over the map ---
  await page.locator(RESET_BTN).click();
  await waitReady(page);
  const beforeWheel = consoleLog.length;
  try {
    const box = await page.locator('.battle-map').first().boundingBox();
    if (box) {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      for (let i = 0; i < 6; i += 1) { await page.mouse.wheel(0, -120); await page.waitForTimeout(40); }
    }
  } catch { /* map not wheelable in this build */ }
  const passiveOnWheel = consoleLog.slice(beforeWheel).filter((e) => /passive event listener/i.test(e.text)).length;
  record('T3-no-passive-on-wheel', false, passiveOnWheel === 0, `passive-listener messages on wheel = ${passiveOnWheel} (optional)`);

  // panel structure (carried from the WO-D132 leg-2 report)
  const seedDefault = await page.$eval(SEED_SELECT, (el) => el.value);
  const seedOptionCount = await page.$$eval(`${SEED_SELECT} option`, (os) => os.length);
  const checkboxCount = await page.locator(VARIANT_CHECKS).count();
  const disabledCount = await page.locator(`${VARIANT_CHECKS}:disabled`).count();
  const resetPresent = (await page.locator(RESET_BTN).count()) === 1;

  const bindingFailures = criteria.filter((c) => c.binding && !c.pass);
  const result = {
    generatedAt: new Date().toISOString(),
    url: URL,
    headSha: headInfo(),
    pass: bindingFailures.length === 0,
    criteria,
    occlusion,
    rosters,
    panel: { seedDefaultAfterReset: seedDefault, seedOptionCount, variantCheckboxCount: checkboxCount, disabledCheckboxCount: disabledCount, resetPresent },
    console: {
      totalMessagesAtLoad: loadConsoleCount,
      errorsAtLoad: loadErrorCount,
      passiveListenerErrorsAtLoad: loadPassiveCount,
      totalMessagesEnd: consoleLog.length,
      summary: summarize(consoleLog),
    },
    steps,
  };
  await writeFile(join(HERE, 'visual-qa.result.json'), JSON.stringify(result, null, 2));

  console.log(`VISUAL-QA ${result.pass ? 'PASS' : 'FAIL'}  (HEAD ${result.headSha})`);
  for (const c of criteria) {
    console.log(`  [${c.pass ? 'PASS' : (c.binding ? 'FAIL' : 'warn')}] ${c.id} — ${c.detail}`);
  }
  console.log(`screenshots: ${steps.length} in shots/`);
  if (bindingFailures.length > 0) {
    console.error(`BINDING FAILURES: ${bindingFailures.map((c) => c.id).join(', ')}`);
    process.exitCode = 1;
  }
} catch (err) {
  console.error('VISUAL-QA ERRORED:', err?.stack || err);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (server) server.kill();
}
