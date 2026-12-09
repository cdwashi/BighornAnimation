// Focused probe for Finding 1 (the 33 "Unable to preventDefault inside passive
// event listener" messages CC saw). Loads the app, then performs REAL wheel/scroll
// over the map and the parameters panel, capturing every console message — to decide
// whether Finding 1 is interaction-triggered (not load-triggered) and whether it
// reproduces at all on the static build in headless Chromium.

import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..', '..');
const SERVER = join(REPO_ROOT, '.claude', 'static-server.mjs');
const URL = 'http://localhost:4173';

const log = [];
const tag = (phase) => (m) => log.push({ phase, type: m.type?.() ?? 'pageerror', text: m.text?.() ?? String(m) });

async function startServer() {
  const proc = spawn(process.execPath, [SERVER], { cwd: REPO_ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((res, rej) => {
    const to = setTimeout(() => rej(new Error('server timeout')), 15000);
    proc.stdout.on('data', (d) => { if (String(d).includes('ready')) { clearTimeout(to); res(); } });
    proc.on('error', rej);
  });
  return proc;
}

function phaseCounts() {
  const by = {};
  for (const e of log) {
    const passive = /passive event listener/i.test(e.text);
    by[e.phase] ??= { total: 0, passive: 0 };
    by[e.phase].total += 1;
    if (passive) by[e.phase].passive += 1;
  }
  return by;
}

let server; let browser; let phase = 'load';
try {
  server = await startServer();
  for (const headless of [true, false]) {
    log.length = 0;
    browser = await chromium.launch({ headless });
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    page.on('console', (m) => tag(phase)(m));
    page.on('pageerror', (e) => log.push({ phase, type: 'pageerror', text: e.message }));

    phase = 'load';
    await page.goto(URL, { waitUntil: 'load' });
    await page.waitForSelector('#simulation-seed', { timeout: 60000 });
    await page.waitForFunction(() => /Full day/.test(document.querySelector('.rail-metrics')?.textContent || ''), null, { timeout: 120000 });

    // wheel over the MAP (left-center) — map zoom handler is the prime suspect
    phase = 'wheel-map';
    await page.mouse.move(560, 480);
    for (let i = 0; i < 6; i += 1) { await page.mouse.wheel(0, 180); await page.waitForTimeout(60); }
    for (let i = 0; i < 6; i += 1) { await page.mouse.wheel(0, -180); await page.waitForTimeout(60); }

    // wheel over the PARAMETERS panel (right) — scrollable variant list
    phase = 'wheel-panel';
    await page.mouse.move(1390, 420);
    for (let i = 0; i < 6; i += 1) { await page.mouse.wheel(0, 200); await page.waitForTimeout(60); }

    await page.waitForTimeout(300);
    const counts = phaseCounts();
    console.log(`\n=== headless=${headless} ===`);
    console.log(JSON.stringify(counts, null, 2));
    const passiveSamples = log.filter((e) => /passive event listener/i.test(e.text)).slice(0, 2);
    if (passiveSamples.length) console.log('passive sample:', passiveSamples[0].text);
    const anySamples = log.slice(0, 3).map((e) => `${e.phase}/${e.type}: ${e.text.slice(0, 90)}`);
    if (anySamples.length) console.log('first messages:', anySamples);
    await browser.close(); browser = undefined;
  }
} catch (err) {
  console.error('PROBE FAILED:', err?.stack || err);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (server) server.kill();
}
