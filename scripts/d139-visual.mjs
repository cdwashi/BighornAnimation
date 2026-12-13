// WO-D138 §4C. Only the copied legacy grader may write its own evidence paths.
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, copyFile, mkdir, mkdtemp, readFile, symlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const mode = process.argv[2];
assert(process.argv.length === 3 && ['--existing', '--card'].includes(mode),
  'Usage: node scripts/d139-visual.mjs --existing | --card');
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const temp = await mkdtemp(join(tmpdir(), 'd139-'));
const qa = join(temp, '.claude', 'visual-qa');
const serverFile = join(temp, '.claude', 'static-server.mjs');
const grader = join(qa, 'visual-qa.mjs');
const url = 'http://localhost:4173';
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();
const result = {
  revision, mode, completed: [], panels: [], layouts: [], focusChecks: [], console: [], intentional: [], errors: [],
};
const log = [];
console.log({ revision, mode, temp });
await mkdir(qa, { recursive: true });
await writeFile(join(temp, 'checkout.txt'), revision + '\n');
await access(join(repo, 'out', 'index.html'));
for (const path of ['out', '.claude/visual-qa/node_modules']) {
  await symlink(join(repo, path), join(temp, path), 'junction');
}
for (const path of ['.claude/static-server.mjs', '.claude/visual-qa/visual-qa.mjs']) {
  await copyFile(join(repo, path), join(temp, path));
  assert((await readFile(join(repo, path))).equals(await readFile(join(temp, path))), path);
}

function existing() {
  const child = spawnSync(process.execPath, [grader], { cwd: qa, encoding: 'utf8' });
  for (const stream of ['stdout', 'stderr']) {
    log.push(child[stream] ?? '');
    process[stream].write(child[stream] ?? '');
  }
  if (child.error) throw child.error;
  if (child.status !== 0) {
    process.exitCode = child.status ?? 1;
    throw Error('Original grader failed: ' + (child.signal ?? child.status));
  }
}

const title = 'Accuracy report card';
const variantNotice = 'Variant playback · no matching headless score in this campaign';
const unavailable = 'Accuracy report unavailable. The reference data could not be verified.';
const scenario = JSON.parse(await readFile(join(repo, 'data/scenarios/little-bighorn-1876/scenario.json'), 'utf8'));
const [mtc, stand] = scenario.variants;
const baselineIds = ['co-c', 'co-e', 'co-f', 'co-i', 'co-l'];
const headless = ['co-d', 'co-e', 'co-f', 'co-i', 'co-l', 'lwm-band'];
let reportData;
let reportSha256;
const normalizeSpace = value => String(value).replace(/\s+/g, ' ').trim();
const clockAt = minute =>
  String(3 + Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0');
const countIncluded = items => {
  const included = items.filter(item => item.scope === 'included');
  return { hits: included.filter(item => item.passed).length, total: included.length };
};
const button = (root, name) => root.getByRole('button', { name, exact: typeof name === 'string' });
const dialog = page => page.getByRole('dialog', { name: title, exact: true });
const region = (root, name) => root.getByRole('region', { name });
const panel = page => page.getByRole('complementary', { name: 'Simulation parameters' });
const seed = page => panel(page).getByRole('combobox', { name: /Seed/i });
const reset = page => button(page, 'Reset to baseline');
const shot = (page, name) => page.screenshot({ path: join(temp, name + '.png') });
const textOf = async locator => (await locator.innerText()).replace(/\s+/g, ' ').trim();
function contains(text, ...patterns) {
  for (const pattern of patterns) {
    if (typeof pattern === 'string') assert(text.includes(pattern), 'Missing ' + pattern + ' in ' + text.slice(0, 450));
    else assert.match(text, pattern);
  }
}

async function ready(page) {
  await page.locator('.rail-metrics').filter({ hasText: 'Full day' }).waitFor({ timeout: 120000 });
  assert.equal(await page.locator('.rail-metrics .error').count(), 0);
}

async function seek(page, tick) {
  const slider = page.getByRole('slider', { name: 'Simulation time' });
  await slider.press(tick === 2160 ? 'End' : 'Home');
  await page.waitForFunction(value =>
    Number(document.querySelector('[aria-label="Simulation time"]').value) === value &&
    document.querySelector('time.clock').innerText.trim() === (value === 2160 ? '21:00' : '03:00'), tick);
}

async function closed(page, label, expected, variants = []) {
  const p = panel(page);
  const roster = p.locator('.destroyed-roster');
  if (variants.includes(stand)) {
    await page.waitForFunction(() =>
      document.querySelector('.destroyed-roster')?.dataset.destroyedIds.split(',').includes('lwm-band'));
  }
  const ids = (await roster.getAttribute('data-destroyed-ids')).split(',').filter(Boolean).sort();
  const state = { label, ids, clock: await textOf(page.locator('time.clock')), controls: [], viewport: page.viewportSize() };
  result.panels.push(state);
  if (variants.includes(stand)) state.lastStandComparison = { headless, browser: ids, binding: false };
  if (expected || variants.length) assert.equal(state.clock, '21:00');
  if (expected) assert.deepEqual(ids, expected);
  assert.equal(Number(await roster.getAttribute('data-destroyed-count')), ids.length);
  assert.equal(await seed(page).inputValue(), '18760600');
  const checks = p.getByRole('checkbox');
  assert.equal(await checks.count(), 7);
  assert.equal(await p.getByRole('checkbox', { checked: true }).count(), variants.length);
  for (const v of variants) assert(await checksFor(page, v).isChecked());
  contains(await textOf(p.getByRole('note')), /outcomes may differ/i, /authoritative reference/i, 'v2');
  const tools = [button(page, /^Reset view/i), page.getByRole('switch', { name: /^Falls/i }), button(page, /^Legend/i)];
  await p.evaluate(el => { el.scrollTop = 0; });
  state.metrics = await p.evaluate(({ scrollTop, clientHeight, scrollHeight }) => ({ scrollTop, clientHeight, scrollHeight }));
  assert.equal(state.metrics.scrollTop, 0);
  for (const control of [seed(page), ...await checks.all(), reset(page), button(page, title), ...tools, p.getByRole('note')]) {
    const hit = await control.evaluate(el => {
      const r = el.getBoundingClientRect();
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return { name: el.labels?.[0]?.innerText ?? el.innerText, box: r.toJSON(), reachable: el.contains(top) };
    });
    state.controls.push(hit);
  }
  await shot(page, label);
  assert.deepEqual(state.controls.filter(c => !c.reachable), []);
  await tools[2].click();
  const legend = region(page, 'Map legend');
  await legend.waitFor();
  await tools[2].click();
  await legend.waitFor({ state: 'hidden' });
  return ids;
}

const checksFor = (page, variant) => panel(page).getByRole('checkbox', { name: variant.label });
async function change(page, action) {
  const before = await page.evaluate(() => window.qaReady);
  await action();
  await page.waitForFunction(previous => window.qaReady > previous, before, { timeout: 120000 });
  await ready(page);
}

async function snapshot(page) {
  return page.evaluate(() => ({
    commands: window.qaCommands, tick: document.querySelector('time.clock').innerText,
    seed: document.querySelector('#simulation-seed').value,
    variants: Array.from(document.querySelectorAll('.variant-option input'), e => e.checked),
    speed: document.querySelector('#playback-speed').value, play: document.querySelector('.play').innerText,
    scroll: [window.scrollX, window.scrollY], mapInput: window.qaMapInput,
  }));
}

// Measure rendered text including wrapped line fragments. Skip closed disclosures.
// Composite translucent paper/ink colors before applying WCAG relative luminance.
function inspect(root) {
  const rgba = color => {
    const channels = color.match(/[\d.]+/g).map(Number);
    if (channels.length === 3) channels.push(1);
    return channels;
  };
  const over = (a, b) => b.map((c, i) => a[i] * a[3] + c * (1 - a[3]));
  function paper(el) {
    if (!el) return [255, 255, 255];
    const bg = rgba(getComputedStyle(el).backgroundColor);
    return bg[3] === 1 ? bg.slice(0, 3) : over(bg, paper(el.parentElement));
  }
  function luminance(rgb) {
    return rgb.reduce((sum, c, i) => {
      const v = c / 255;
      return sum + [0.2126, 0.7152, 0.0722][i] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    }, 0.05);
  }
  function contrast(color, bg) {
    const ratio = luminance(over(rgba(color), bg)) / luminance(bg);
    return Math.max(ratio, 1 / ratio);
  }
  const bounds = root.getBoundingClientRect();
  const issues = [];
  let minContrast = Infinity;
  const boxes = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const el = node.parentElement;
    if (!node.textContent.trim() || !el.checkVisibility() || el.closest('option')) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const rects = [...range.getClientRects()].filter(r => r.width && r.height);
    if (!rects.length) continue;
    const css = getComputedStyle(el);
    const ratio = contrast(css.color, paper(el));
    minContrast = Math.min(minContrast, ratio);
    let left = bounds.left, right = bounds.right;
    for (let a = el; a && a !== root; a = a.parentElement) {
      if (getComputedStyle(a).overflowX !== 'visible') {
        const r = a.getBoundingClientRect();
        left = Math.max(left, r.left);
        right = Math.min(right, r.right);
      }
    }
    if (ratio < 4.5 || parseFloat(css.fontSize) < 16 ||
      rects.some(r => r.left < left - 1 || r.right > right + 1)) {
      issues.push({ text: node.textContent.slice(0, 100), ratio, size: css.fontSize, left, right, rects: rects.map(r => r.toJSON()) });
    }
  }
  for (const el of root.querySelectorAll('section,summary,button,select,h2,h3')) {
    if (el.checkVisibility()) boxes.push({ label: el.innerText.slice(0, 50), box: el.getBoundingClientRect().toJSON() });
  }
  const focused = document.activeElement;
  const style = getComputedStyle(focused);
  const offset = parseFloat(style.outlineOffset) || 0;
  const focusRatio = offset < 0 ? contrast(style.outlineColor, paper(focused))
    : offset > 0 ? contrast(style.outlineColor, paper(focused.parentElement))
      : Math.min(contrast(style.outlineColor, paper(focused)), contrast(style.outlineColor, paper(focused.parentElement)));
  const scrollers = [root, ...root.querySelectorAll('*')].filter(el =>
    el.checkVisibility() && el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY));
  for (const el of [document.documentElement, root, ...scrollers]) {
    if (el.scrollWidth > el.clientWidth + 1) issues.push('overflow ' + el.tagName);
  }
  return {
    issues, boxes, minContrast, bounds: bounds.toJSON(), scrollers: scrollers.length,
    focus: { label: focused.tagName, inside: root.contains(focused), outlineStyle: style.outlineStyle,
      ratio: focusRatio, width: parseFloat(style.outlineWidth), offset },
  };
}

function inspectFocus(root) {
  const rgba = color => {
    const channels = color.match(/[\d.]+/g).map(Number);
    if (channels.length === 3) channels.push(1);
    return channels;
  };
  const over = (a, b) => b.map((c, i) => a[i] * a[3] + c * (1 - a[3]));
  function paper(el) {
    if (!el) return [255, 255, 255];
    const bg = rgba(getComputedStyle(el).backgroundColor);
    return bg[3] === 1 ? bg.slice(0, 3) : over(bg, paper(el.parentElement));
  }
  function luminance(rgb) {
    return rgb.reduce((sum, c, i) => {
      const v = c / 255;
      return sum + [0.2126, 0.7152, 0.0722][i] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    }, 0.05);
  }
  function contrast(color, bg) {
    const ratio = luminance(over(rgba(color), bg)) / luminance(bg);
    return Math.max(ratio, 1 / ratio);
  }
  const active = document.activeElement;
  const style = getComputedStyle(active);
  const offset = parseFloat(style.outlineOffset) || 0;
  const ratio = offset < 0 ? contrast(style.outlineColor, paper(active))
    : offset > 0 ? contrast(style.outlineColor, paper(active.parentElement))
      : Math.min(contrast(style.outlineColor, paper(active)), contrast(style.outlineColor, paper(active.parentElement)));
  const r = active.getBoundingClientRect();
  const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return {
    index: [...root.querySelectorAll('*')].indexOf(active),
    tag: active.tagName,
    label: (active.getAttribute('aria-label') || active.innerText || active.tagName).replace(/\s+/g, ' ').trim().slice(0, 80),
    inside: root.contains(active),
    obscured: !(r.width > 0 && r.height > 0 && hit && active.contains(hit)),
    outlineStyle: style.outlineStyle,
    width: parseFloat(style.outlineWidth),
    offset,
    color: style.outlineColor,
    ratio,
  };
}

function assertFocusStop(stop, context) {
  assert(stop.inside && !stop.obscured && stop.outlineStyle !== 'none' && stop.width > 0 && stop.ratio >= 3,
    context + ': ' + JSON.stringify(stop));
}

async function checkTabStops(page, d, label, minExpected) {
  const initial = await d.evaluate(inspectFocus);
  assertFocusStop(initial, label + ' initial');
  const expected = await d.evaluate(el =>
    [...el.querySelectorAll('button, select, summary, a[href], input, textarea, [tabindex="0"]')]
      .filter(node => !node.disabled && node.checkVisibility())
      .map(node => [...el.querySelectorAll('*')].indexOf(node)));
  assert(expected.length >= minExpected, label + ' tab stop count ' + expected.length + ' < ' + minExpected);
  const stops = [{ step: 'initial', ...initial }];
  await page.keyboard.press('Shift+Tab');
  const wrapBack = await d.evaluate(inspectFocus);
  assertFocusStop(wrapBack, label + ' Shift+Tab wrap');
  assert.equal(wrapBack.index, expected.at(-1), label + ' Shift+Tab did not wrap to last tab stop');
  stops.push({ step: 'Shift+Tab->last', ...wrapBack });
  const visited = [];
  for (let i = 0; i < expected.length; i++) {
    await page.keyboard.press('Tab');
    const stop = await d.evaluate(inspectFocus);
    assertFocusStop(stop, label + ' Tab #' + (i + 1));
    visited.push(stop.index);
    stops.push({ step: 'Tab#' + (i + 1), ...stop });
  }
  assert.deepEqual(visited, expected, label + ' Tab order mismatch');
  await page.keyboard.press('Tab');
  const wrapForward = await d.evaluate(inspectFocus);
  assertFocusStop(wrapForward, label + ' Tab wrap');
  assert.equal(wrapForward.index, expected[0], label + ' Tab did not wrap to first tab stop');
  stops.push({ step: 'Tab->first', ...wrapForward });
  await page.keyboard.press('Shift+Tab');
  const wrapBackFromFirst = await d.evaluate(inspectFocus);
  assertFocusStop(wrapBackFromFirst, label + ' Shift+Tab from first');
  assert.equal(wrapBackFromFirst.index, expected.at(-1), label + ' Shift+Tab from first did not wrap to last');
  stops.push({ step: 'Shift+Tab->last2', ...wrapBackFromFirst });
  result.focusChecks.push({
    label,
    expectedCount: expected.length,
    minOutlineRatio: Math.min(...stops.map(s => s.ratio)),
    stops: stops.map(({ step, tag, label: text, outlineStyle, width, offset, ratio }) =>
      ({ step, tag, label: text, outlineStyle, width, offset, ratio: Number(ratio.toFixed(2)) })),
  });
}

async function layout(page, name, focus = false) {
  const d = dialog(page);
  const data = await d.evaluate(inspect);
  result.layouts.push({ name, ...data });
  const { width, height } = page.viewportSize();
  const b = data.bounds;
  const close = await button(d, 'Close').boundingBox();
  await shot(page, name);
  assert(b.left >= 0 && b.top >= 0 && b.right <= width + 1 && b.bottom <= height + 1);
  assert(close.width >= 44 && close.height >= 44 && close.x >= 0 && close.y >= 0 &&
    close.x + close.width <= width && close.y + close.height <= height);
  assert(await button(d, 'Close').evaluate(el => {
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
  }));
  assert.deepEqual(data.issues.slice(0, 5), []);
  assert.equal(data.scrollers, 1);
  if (focus) {
    assert(data.focus.inside && data.focus.outlineStyle !== 'none' && data.focus.width > 0 && data.focus.ratio >= 3,
      JSON.stringify(data.focus));
  }
}

async function toggle(scope, pattern) {
  const summary = scope.locator('summary').filter({ hasText: pattern });
  await summary.click();
  return summary.locator('..');
}

async function verifyGateResults(gatesSection) {
  const rows = await gatesSection.evaluate(el =>
    [...el.querySelectorAll(':scope > dl')].map(dl =>
      [...dl.querySelectorAll(':scope > div')].map(div => ({
        dt: div.querySelector('dt')?.innerText.replace(/\s+/g, ' ').trim() ?? '',
        dd: div.querySelector('dd')?.innerText.replace(/\s+/g, ' ').trim() ?? '',
      }))));
  assert.equal(rows.length, 5, 'Expected 5 gate rows (C1-C4 + All four)');
  const expected = [
    {
      title: /^C1\b/, criterion: [/70%/, /50%/], verdict: 'FAIL', wrong: 'PASS',
      baseline: ['FAIL', 'HIGH 2/5 (40%)', 'Overall 5/10 (50%)'], passing: '0/50 (0%)',
    },
    {
      title: /^C2\b/, criterion: [/bounds/i, /flagship/i], verdict: 'FAIL', wrong: 'PASS',
      baseline: ['FAIL · 6/9'], passing: '0/50 (0%)',
    },
    {
      title: /^C3\b/, criterion: [/HIGH/i, /minute/i], verdict: 'FAIL', wrong: 'PASS',
      baseline: ['FAIL · 4/13'], passing: '0/50 (0%)',
    },
    {
      title: /^C4\b/, criterion: [/80%/], verdict: 'PASS', wrong: 'FAIL',
      baseline: ['PASS · 12/14 (85.7%)'], passing: '50/50 (100%)',
    },
    {
      title: /^All four\b/i, criterion: [/same run/i], verdict: 'FAIL', wrong: 'PASS',
      baseline: ['FAIL'], passing: '0/50 (0%)',
    },
  ];
  for (let i = 0; i < expected.length; i++) {
    const row = rows[i];
    const spec = expected[i];
    assert.equal(row.length, 3, 'Gate row ' + i + ' column count');
    assert.match(row[0].dt, spec.title);
    contains(row[0].dd, ...spec.criterion);
    assert.equal(row[1].dt, 'Baseline');
    contains(row[1].dd, spec.verdict, ...spec.baseline);
    assert(!new RegExp('\\b' + spec.wrong + '\\b').test(row[1].dd),
      'Unexpected ' + spec.wrong + ' in gate row ' + row[0].dt + ': ' + row[1].dd);
    assert.equal(row[2].dt, 'Runs passing');
    assert.equal(row[2].dd, spec.passing);
  }
  contains(await textOf(gatesSection), /\bC5\b/, /Limited headless evidence/i, /no 50.run C5 result/i,
    'engine/tests/m4a-gates.test.ts', '18760625', '2160', 'D134', '18760600');
}

async function verifyRunsList(runsDetails, state, activeVariants) {
  const rows = await runsDetails.evaluate(el =>
    [...el.children].filter(child => child.tagName !== 'SUMMARY').map(row => ({
      text: row.innerText.replace(/\s+/g, ' ').trim(),
      ariaCurrent: row.getAttribute('aria-current'),
      fields: [...row.querySelectorAll(':scope > div')].map(div => ({
        dt: div.querySelector('dt')?.innerText.replace(/\s+/g, ' ').trim() ?? '',
        dd: div.querySelector('dd')?.innerText.replace(/\s+/g, ' ').trim() ?? '',
      })),
    })));
  assert.equal(rows.length, 50, 'Expected exactly 50 run rows without deduplication');
  const expectedSeeds = Array.from({ length: 50 }, (_, i) => String(18760600 + i));
  const rawSeeds = rows.flatMap(row => row.text.match(/187606\d\d/g) ?? []);
  assert.deepEqual(rawSeeds, expectedSeeds, 'Expected 50 ordered seed rows without dedup');
  const currentRows = rows.filter(row => row.ariaCurrent === 'true');
  assert.equal(currentRows.length, activeVariants.length ? 0 : 1);
  assert.equal(reportData.runs.length, 50);
  for (let i = 0; i < 50; i++) {
    const run = reportData.runs[i];
    const row = rows[i];
    const expectedSeed = 18760600 + i;
    assert.equal(run.seed, expectedSeed);
    assert.equal(row.fields.length, 7, 'Run row ' + expectedSeed + ' field count');
    assert.equal(row.fields[0].dt, 'Seed ' + expectedSeed);
    const isBaseline = expectedSeed === 18760600;
    const isPlayback = !activeVariants.length && String(expectedSeed) === state.seed;
    assert.equal(row.fields[0].dd.includes('Baseline'), isBaseline, 'Baseline label on ' + expectedSeed);
    assert.equal(row.fields[0].dd.includes('Playback'), isPlayback, 'Playback label on ' + expectedSeed);
    assert.equal(row.ariaCurrent === 'true', isPlayback, 'aria-current on ' + expectedSeed);
    for (let g = 0; g < 4; g++) {
      const comp = run.components[g];
      const { hits, total } = countIncluded(comp.items);
      assert.equal(row.fields[g + 1].dt, 'C' + (g + 1));
      assert.equal(row.fields[g + 1].dd, (comp.passed ? 'PASS' : 'FAIL') + ' ' + hits + '/' + total,
        'Run ' + expectedSeed + ' C' + (g + 1));
    }
    assert.equal(row.fields[5].dt, 'All four');
    assert.equal(row.fields[5].dd, run.passed ? 'PASS' : 'FAIL', 'Run ' + expectedSeed + ' All four');
    assert.equal(row.fields[6].dt, 'Composite');
    assert.equal(row.fields[6].dd, (run.composite * 100).toFixed(4) + '%', 'Run ' + expectedSeed + ' Composite');
  }
  // Hardcoded §1 spot checks independent of reportData.
  assert.deepEqual(rows[0].fields.slice(1).map(f => f.dd),
    ['FAIL 5/10', 'FAIL 6/9', 'FAIL 4/13', 'PASS 12/14', 'FAIL', '54.7161%']);
  assert.deepEqual(rows[25].fields.slice(1).map(f => f.dd),
    ['FAIL 5/10', 'FAIL 4/9', 'FAIL 5/13', 'PASS 12/14', 'FAIL', '51.0836%']);
}

async function verifyComponentSummaries(itemsSection, expectedRun, hardcodedCounts) {
  const summaries = await itemsSection.evaluate(el =>
    [...el.querySelectorAll(':scope > details > summary')].map(s => s.innerText.replace(/\s+/g, ' ').trim()));
  assert.equal(summaries.length, 4, 'Expected 4 component disclosures in Item details');
  for (let i = 0; i < 4; i++) {
    const comp = expectedRun.components[i];
    const { hits, total } = countIncluded(comp.items);
    const expectedVerdict = comp.passed ? 'PASS' : 'FAIL';
    const wrongVerdict = comp.passed ? 'FAIL' : 'PASS';
    const summary = summaries[i];
    assert(summary.startsWith(comp.id + ' · ' + comp.label), 'Component summary prefix: ' + summary);
    contains(summary, expectedVerdict + ' · ' + hits + '/' + total);
    if (hardcodedCounts) contains(summary, hardcodedCounts[i]);
    assert(!new RegExp('\\b' + wrongVerdict + '\\b').test(summary), 'Swapped verdict in summary: ' + summary);
  }
}

async function verifyComponentItems(componentDetails, componentData, evidenceById, gateId) {
  const rendered = await componentDetails.evaluate(el =>
    [...el.querySelectorAll(':scope > article')].map(article => {
      const heading = article.querySelector('h4')?.innerText.replace(/\s+/g, ' ').trim() ?? '';
      const badge = article.querySelector('h4 span')?.innerText.replace(/\s+/g, ' ').trim() ?? '';
      const meta = article.querySelector(':scope > p')?.innerText.replace(/\s+/g, ' ').trim() ?? '';
      const codeId = article.querySelector(':scope > p code')?.innerText.trim() ?? '';
      const values = Object.fromEntries(
        [...article.querySelectorAll('.accuracy-values > div')].map(div => [
          div.querySelector('dt')?.innerText.replace(/\s+/g, ' ').trim() ?? '',
          div.querySelector('dd')?.innerText.replace(/\s+/g, ' ').trim() ?? '',
        ]),
      );
      const bodyText = article.innerText.replace(/\s+/g, ' ').trim();
      const sourceDetails = article.querySelector('details');
      const sourceSummary = sourceDetails?.querySelector('summary')?.innerText.replace(/\s+/g, ' ').trim() ?? '';
      const sourceText = sourceDetails?.innerText.replace(/\s+/g, ' ').trim() ?? '';
      return {
        heading, badge, meta, codeId, values, bodyText, sourceSummary, sourceText,
        sourceOpen: Boolean(sourceDetails?.open),
      };
    }));
  assert.equal(rendered.length, componentData.items.length, gateId + ' exact item count');
  const byId = new Map();
  for (let i = 0; i < componentData.items.length; i++) {
    const item = componentData.items[i];
    const ev = evidenceById[item.id];
    const dom = rendered[i];
    assert.equal(dom.codeId, item.id, gateId + ' item order at ' + i);
    const expectedBadge = item.passed ? 'HIT' : 'MISS';
    assert.equal(dom.badge, expectedBadge, gateId + ' verdict for ' + item.id);
    assert.equal(dom.heading, expectedBadge + ' · ' + item.label, gateId + ' heading for ' + item.id);
    contains(dom.meta, item.id, item.confidence, item.scope === 'included' ? 'Included' : 'Excluded from gate');
    const casualty = item.id.endsWith(':killed') || item.id.endsWith(':wounded');
    const wounded = item.id === 'lakota-cheyenne-coalition:wounded';
    const expectedValue = wounded && ev.references[0]?.bounds ? 'Exactly ' + ev.references[0].bounds.best
      : casualty ? item.expected.replaceAll('.0', '') : item.expected;
    contains(dom.values['Expected'] ?? '', expectedValue);
    if (ev.minute !== undefined) contains(dom.values['Expected'] ?? '', clockAt(ev.minute));
    if (ev.byMinute !== undefined) contains(dom.values['Expected'] ?? '', clockAt(ev.byMinute));
    if (ev.holdingRadiusMeters) {
      contains(dom.values['Expected'] ?? '', ev.landmarkId, ev.holdingRadiusMeters + ' m');
    }
    if (ev.exam) contains(dom.values['Expected'] ?? '', clockAt(ev.exam.minute));
    contains(dom.values['Headless actual'] ?? '', item.actual);
    if (item.id.startsWith('cp-')) contains(dom.values['Headless actual'] ?? '', 'Nearest sample');
    if (ev.assertionId) contains(dom.bodyText, ev.assertionId);
    assert(dom.sourceOpen, item.id + ' source disclosure must be open');
    contains(dom.sourceSummary, /source/i, item.label);
    const sourceBody = dom.sourceText.slice(dom.sourceSummary.length).trim();
    assert(sourceBody.length > 0, item.id + ' source body empty');
    if (ev.exam) {
      contains(sourceBody, normalizeSpace(ev.exam.target.description), normalizeSpace(ev.exam.resolutionNote),
        'Atmospheric factor ' + ev.exam.atmosphericFactor);
      if (ev.exam.failingFactor) contains(sourceBody, normalizeSpace(ev.exam.failingFactor));
    }
    for (const ref of ev.references) {
      contains(sourceBody, 'scenario.json · ' + ref.path, ref.confidence);
      if (ref.bounds && !wounded) {
        contains(sourceBody, 'Low ' + ref.bounds.low, 'Best ' + ref.bounds.best, 'High ' + ref.bounds.high);
      }
      for (const source of ref.sources) {
        contains(sourceBody, source.key, normalizeSpace(source.citation));
        if (source.locus) contains(sourceBody, normalizeSpace(source.locus));
      }
      if (ref.note) contains(sourceBody, normalizeSpace(ref.note));
    }
    byId.set(item.id, dom);
  }
  // Hardcoded WO-D138 §1 per-item checks on their specific item articles (cannot pass via swapped verdicts).
  const checkItem = (id, badge, expectedParts, actualParts, extraParts = []) => {
    const dom = byId.get(id);
    assert(dom, 'Missing item ' + id);
    assert.equal(dom.badge, badge, 'Hardcoded verdict for ' + id);
    contains(dom.values['Expected'] ?? '', ...expectedParts);
    contains(dom.values['Headless actual'] ?? '', ...actualParts);
    if (extraParts.length) contains(dom.bodyText, ...extraParts);
  };
  if (gateId === 'C1') {
    checkItem('cp-reno-hill', 'MISS', [/50\s*m/, /15\s*min/], [/0\.0\s*m/, '42.5'], ['HIGH', 'Included']);
  } else if (gateId === 'C2') {
    checkItem('us-7th-cavalry:killed', 'MISS', ['235', '285'], ['225'], ['HIGH']);
    checkItem('us-7th-cavalry:wounded', 'MISS', ['45', '60'], ['15'], ['HIGH']);
    checkItem('lakota-cheyenne-coalition:killed', 'HIT', ['36', '136'], ['55'],
      ['DISPUTED', '36', '60', '136', 'Red Horse']);
    checkItem('lakota-cheyenne-coalition:wounded', 'MISS', ['Exactly 160'], ['150'],
      ['MEDIUM', 'Bounds are unavailable', 'Red Horse']);
    checkItem('flagship:co-c', 'HIT', ['DESTROYED'], ['DESTROYED'], ['HIGH', 'co-c:DESTROYED:840']);
  } else if (gateId === 'C3') {
    checkItem('co-c:DESTROYED:840', 'MISS', ['840', '17:00'], ['not destroyed by deadline'], ['HIGH']);
    checkItem('co-a:HOLDING_AT:1080', 'HIT', ['250 m', 'model radius'], ['0.0 m'], ['HIGH']);
  } else if (gateId === 'C4') {
    checkItem('obs-scouts-pony-herd', 'HIT', ['seen', '04:00'], ['seen'], ['MEDIUM']);
    checkItem('obs-custer-crows-nest-haze', 'HIT', ['unseen', '08:00'], ['unseen'], ['MEDIUM', '0.5']);
    checkItem('obs-custer-weir-village', 'MISS', ['seen'], ['unseen'], ['MEDIUM']);
    checkItem('obs-cheyenne-custer-column', 'MISS', ['seen'], ['unseen'], ['MEDIUM']);
  }
}

async function details(page, name, state) {
  const d = dialog(page);
  const sections = [/Playback/i, /Selected baseline/i, /Gate results/i, /Distribution/i, /Crow.s Nest/i,
    /Item details/i, /Limits/i, /Provenance/i].map(pattern => region(d, pattern));
  let last = -1;
  for (const section of sections) {
    const index = await section.evaluate(el => [...document.querySelectorAll('*')].indexOf(el));
    assert(index > last, 'Section order: ' + section);
    last = index;
    await section.evaluate(el => el.scrollIntoView({ block: 'center' }));
  }
  const [, baselineSection, gates, distribution, nest, items, limits, provenance] = sections;
  contains(await textOf(baselineSection), '18760600', /headless/i, /end of day|21:00/i,
    /Calibration criteria unmet/i, /C1\s+FAIL\s*C2\s+FAIL\s*C3\s+FAIL\s*C4\s+PASS/i,
    /\b0 (?:of 50|\/ 50)|\b0\/50/i, /outcomes may differ in the browser/i, /authoritative reference/i);
  await verifyGateResults(gates);
  const beforeDisclosure = await d.evaluate(el => {
    const range = document.createRange();
    range.setStart(el, 0);
    range.setEndBefore(el.querySelector('details'));
    return range.toString().replace(/\s+/g, ' ');
  });
  contains(beforeDisclosure, /outcomes may differ in the browser/i,
    /C1\s+FAIL\s*C2\s+FAIL\s*C3\s+FAIL\s*C4\s+PASS/i);
  contains(await textOf(distribution), '54.7161%', '52.5409%', '48.3059%', '56.6392%', '43.6050%', '59.4170%',
    '27/50', '25/50', '18760617', '18760637', 'F4', /wounded/i, /50\/50/, '71', '258', '192',
    /C1\s+35%.*C2\s+25%.*C3\s+25%.*C4\s+15%/,
    /C1\s+5\s*[–-]\s*5\/10/, /C2\s+2\s*[–-]\s*7\/9/, /C3\s+2\s*[–-]\s*5\/13/, /C4\s+12\s*[–-]\s*12\/14/);
  contains(await textOf(nest), '04:00', '08:00', /pony herd/i, /village/i, /haze/i, '0.5',
    /both tests pass/i, '12/14', /outside/i, /shared|reuse|same exam/i);
  contains(await textOf(limits), 'O5', /terminal/i, /confidence/i, 'D118', /D119[–-]120/,
    'D134', '18760600', '21:00', 'v-organized-last-stand', 'co-d', /unknown/i, 'v2');
  contains(await textOf(provenance), 'little-bighorn-1876', '68325eff', '04bbea4', 'D112',
    '18760600', '2160', '18760625', /movement-only/i, 'node scripts/d139-accuracy.mjs --verify');
  await nest.evaluate(el => el.scrollIntoView({ block: 'center' }));
  await shot(page, name + '-nest');
  const active = scenario.variants.filter((_, i) => state.variants[i]);
  const runs = await toggle(d, /50.*(?:seeds|runs)/i);
  await verifyRunsList(runs, state, active);
  await layout(page, name + '-runs');
  await toggle(d, /50.*(?:seeds|runs)/i);
  const baselineRun = reportData.runs.find(run => run.seed === 18760600);
  assert(baselineRun, 'Missing baseline run 18760600');
  await verifyComponentSummaries(items, baselineRun, ['FAIL · 5/10', 'FAIL · 6/9', 'FAIL · 4/13', 'PASS · 12/14']);
  for (let i = 0; i < 4; i++) {
    const gateId = 'C' + (i + 1);
    const expectedCount = [10, 9, 13, 14][i];
    const component = await toggle(items, new RegExp('^\\s*' + gateId + '\\b', 'i'));
    assert.equal(await component.locator(':scope > article').count(), expectedCount, gateId + ' article count');
    const sources = component.locator(':scope > article details > summary').filter({ hasText: /source/i });
    assert.equal(await sources.count(), expectedCount, gateId + ' source summary count');
    for (const source of await sources.all()) await source.click();
    assertFocusStop(await d.evaluate(inspectFocus), name + '-' + gateId + ' source summary');
    await verifyComponentItems(component, baselineRun.components[i], reportData.evidence[gateId], gateId);
    const end = sources.last().locator('..');
    assert((await textOf(end)).length > (await textOf(sources.last())).length);
    await end.evaluate(el => el.scrollIntoView({ block: 'end' }));
    await layout(page, name + '-' + gateId, true);
  }
  const hashes = await toggle(provenance, /hashes/i);
  const hashesText = await textOf(hashes);
  contains(hashesText, reportSha256, reportData.provenance.inputDigest);
  for (const [path, hash] of Object.entries(reportData.provenance.inputHashes)) {
    contains(hashesText, path, hash);
  }
  await hashes.evaluate(el => el.scrollIntoView({ block: 'end' }));
  await layout(page, name + '-hashes', true);
}

async function verifyIdentity(page, state) {
  const d = dialog(page);
  const playback = await textOf(region(d, /Playback/i));
  contains(playback, state.tick, state.seed);
  const active = scenario.variants.filter((_, i) => state.variants[i]);
  for (const v of active) contains(playback, v.id, v.label);
  const alternate = !active.length && state.seed === '18760625';
  if (active.length) {
    contains(playback, variantNotice);
    assert.doesNotMatch(playback, /\d+(\.\d+)?%/);
  } else assert(!playback.includes(variantNotice));
  contains(await textOf(region(d, /Selected baseline/i)), '18760600', /headless/i, /end of day|21:00/i,
    /C1\s+FAIL\s*C2\s+FAIL\s*C3\s+FAIL\s*C4\s+PASS/i);
  const visible = await textOf(d);
  contains(visible, '54.7161%', /outcomes may differ in the browser/i, /authoritative reference/i);
  const gatesSection = region(d, /Gate results/i);
  await verifyGateResults(gatesSection);
  const gatesBefore = await textOf(gatesSection);
  const items = region(d, /Item details/i);
  const choose = items.getByRole('combobox', { name: /Detail.*seed/i });
  assert.equal(await choose.count(), alternate ? 1 : 0);
  if (alternate) assert.equal(await choose.inputValue(), '18760600');
  const baselineRun = reportData.runs.find(run => run.seed === 18760600);
  await verifyComponentSummaries(items, baselineRun, ['FAIL · 5/10', 'FAIL · 6/9', 'FAIL · 4/13', 'PASS · 12/14']);
  const runs = await toggle(d, /50.*(?:seeds|runs)/i);
  await verifyRunsList(runs, state, active);
  await toggle(d, /50.*(?:seeds|runs)/i);
  if (alternate) {
    await choose.selectOption(state.seed);
    const playbackRun = reportData.runs.find(run => run.seed === 18760625);
    contains(await textOf(items), '18760625', '51.0836%');
    await verifyComponentSummaries(items, playbackRun, ['FAIL · 5/10', 'FAIL · 4/9', 'FAIL · 5/13', 'PASS · 12/14']);
    assert.equal(await textOf(gatesSection), gatesBefore);
    const c2 = await toggle(items, /^\s*C2\b/i);
    const c2Articles = await c2.evaluate(el =>
      [...el.querySelectorAll(':scope > article')].map(a => ({
        id: a.querySelector(':scope > p code')?.innerText.trim() ?? '',
        badge: a.querySelector('h4 span')?.innerText.trim() ?? '',
        text: a.innerText.replace(/\s+/g, ' ').trim(),
      })));
    const coC = c2Articles.find(a => a.id === 'flagship:co-c');
    const usKilled = c2Articles.find(a => a.id === 'us-7th-cavalry:killed');
    assert.equal(coC?.badge, 'MISS');
    contains(coC.text, 'SHAKEN');
    assert.equal(usKilled?.badge, 'MISS');
    contains(usKilled.text, '190');
    await toggle(items, /^\s*C2\b/i);
    const c3 = await toggle(items, /^\s*C3\b/i);
    const c3Articles = await c3.evaluate(el =>
      [...el.querySelectorAll(':scope > article')].map(a => ({
        id: a.querySelector(':scope > p code')?.innerText.trim() ?? '',
        badge: a.querySelector('h4 span')?.innerText.trim() ?? '',
        text: a.innerText.replace(/\s+/g, ' ').trim(),
      })));
    const coM = c3Articles.find(a => a.id === 'co-m:HOLDING_AT:1080');
    assert.equal(coM?.badge, 'HIT');
    contains(coM.text, '0.0 m from reno-hill');
    await toggle(items, /^\s*C3\b/i);
  }
}

async function exercise(page, name, { touch = false, full = false, fault } = {}) {
  const opener = button(page, title);
  const d = dialog(page);
  const before = await snapshot(page);
  assert.equal(await d.count(), 0);
  if (touch) await opener.tap();
  else {
    await opener.focus();
    await page.keyboard.press('Enter');
  }
  await d.waitFor();
  assert(await d.evaluate(el => el.matches(':modal') && el.hasAttribute('aria-labelledby')));
  assert(await d.getByRole('heading', { name: title, exact: true }).evaluate(el => document.activeElement === el));
  if (fault) {
    await d.getByText(unavailable, { exact: false }).waitFor();
    contains(await textOf(d), before.seed, before.tick);
    assert.doesNotMatch(await textOf(d), /C[1-5]\b|PASS|FAIL|\d+%|\/50|pony herd|Crow.s Nest|calibration criteria/i);
    assert(await button(d, 'Close').isVisible());
    await checkTabStops(page, d, name + '-error', 3);
    await shot(page, name + '-error');
    await button(d, 'Retry').click();
  }
  await region(d, /Gate results/i).waitFor();
  assert(await d.locator('[aria-live="polite"], [role="status"]').count() > 0, 'polite report announcements');
  await page.evaluate(() => document.fonts.ready);
  const alternate = !before.variants.some(Boolean) && before.seed === '18760625';
  if (full) {
    await layout(page, name + '-top', true);
    await page.evaluate(() => document.querySelector('#simulation-seed').focus());
    assert(await d.getByRole('heading', { name: title, exact: true }).evaluate(el => document.activeElement === el),
      'background element stole focus from modal dialog');
    await checkTabStops(page, d, name, 8);
    await page.mouse.move(2, 2);
    await page.mouse.wheel(0, 300);
    await page.keyboard.press('ArrowRight');
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  } else if (alternate) {
    await checkTabStops(page, d, name, 9);
  }
  await verifyIdentity(page, before);
  if (full) await details(page, name, before);
  else await shot(page, name);
  if (touch) await button(d, 'Close').tap();
  else if (full || fault) await button(d, 'Close').click();
  else await page.keyboard.press('Escape');
  await d.waitFor({ state: 'hidden' });
  assert(await opener.evaluate(el => document.activeElement === el), 'focus return');
  assert.deepEqual(await snapshot(page), before);
}

async function desktop(page, width) {
  const prefix = String(width) + '-';
  await closed(page, prefix + 'load');
  await exercise(page, prefix + 'initial', { full: true });
  await closed(page, prefix + 'closed');
  await seek(page, 2160);
  await closed(page, prefix + 'baseline', baselineIds);
  await exercise(page, prefix + 'end');
  await closed(page, prefix + 'end-closed', baselineIds);
  await change(page, () => checksFor(page, stand).check());
  const ids = await closed(page, prefix + 'stand', undefined, [stand]);
  assert.notDeepEqual(ids, baselineIds);
  assert.notDeepEqual(ids, ['co-l']);
  await exercise(page, prefix + 'stand-open');
  await closed(page, prefix + 'stand-closed', ids, [stand]);
  await change(page, () => reset(page).click());
  await change(page, () => checksFor(page, mtc).check());
  await closed(page, prefix + 'mtc', ['co-l'], [mtc]);
  await exercise(page, prefix + 'mtc-open');
  await closed(page, prefix + 'mtc-closed', ['co-l'], [mtc]);
  if (width === 1600) {
    await change(page, () => checksFor(page, stand).check());
    assert.equal(await panel(page).getByRole('checkbox', { checked: true }).count(), 2);
    await exercise(page, 'pair');
    await change(page, () => reset(page).click());
    await change(page, () => seed(page).selectOption('18760625'));
    assert.equal(await seed(page).inputValue(), '18760625');
    await exercise(page, 'alternate');
    await seek(page, 0);
    await exercise(page, 'alternate-reopened');
    await change(page, () => reset(page).click());
    await closed(page, 'reset');
    await exercise(page, 'reset-open');
  }
}

async function runCase(browser, name, width, height, scale = 1, fault) {
  const touch = width <= 390;
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, deviceScaleFactor: scale });
  page.setDefaultTimeout(15000);
  const requests = [];
  const report = address => new URL(address, url).pathname === '/accuracy/d139.json';
  const intentional = address => fault === 'missing' && address && report(address) && requests.length === 1;
  const error = message => result.errors.push({ name, message });
  page.on('pageerror', e => error(e.stack ?? e.message));
  page.on('console', m => {
    const entry = { name, type: m.type(), message: m.text(), url: m.location().url };
    if (intentional(entry.url) && /404/.test(entry.message)) result.intentional.push(entry);
    else {
      result.console.push(entry);
      if (entry.type === 'error' || /passive event listener/i.test(entry.message)) error(entry);
    }
  });
  page.on('response', r => {
    if (r.status() >= 400 && !intentional(r.url())) error([r.status(), r.url()]);
  });
  page.on('requestfailed', r => error([r.url(), r.failure()]));
  try {
    await page.addInitScript(() => {
      window.qaReady = 0;
      window.qaCommands = [];
      window.qaMapInput = [];
      const original = Worker.prototype.postMessage;
      const workers = new WeakSet();
      Worker.prototype.postMessage = function (message, ...args) {
        if (!workers.has(this)) {
          workers.add(this);
          this.addEventListener('message', e => {
            if (e.data.type === 'ready') window.qaReady++;
          });
        }
        if (message.type !== 'viewshed') window.qaCommands.push(message.type);
        return original.call(this, message, ...args);
      };
      for (const type of ['wheel', 'keydown']) {
        document.addEventListener(type, e => {
          if (e.target.closest?.('.battle-map')) window.qaMapInput.push(type);
        }, true);
      }
    });
    await page.route(address => report(address.href), async route => {
      const address = route.request().url();
      requests.push(address);
      if (!fault || requests.length > 1) return route.continue();
      result.intentional.push({ name, fault, address });
      if (fault === 'missing') return route.fulfill({ status: 404, body: 'not found' });
      if (fault === 'malformed') return route.fulfill({ contentType: 'application/json', body: '{"runs":' });
      const original = await route.fetch();
      return route.fulfill({ response: original, body: (await original.text()) + ' ' });
    });
    await page.goto(url, { waitUntil: 'load', timeout: 60000 });
    await ready(page);
    assert.equal(requests.length, 0, 'report requested before first open');
    if (fault) {
      await exercise(page, name, { fault });
      await seek(page, 2160);
    } else if (width >= 1280) await desktop(page, width);
    else await exercise(page, name, { touch, full: true });
    assert.equal(requests.length, fault ? 2 : 1);
    for (const address of requests) {
      assert.equal(new URL(address).origin, url);
      assert.match(new URL(address).search, /[a-f0-9]{64}/i);
    }
    assert.deepEqual(result.errors, []);
    result.completed.push(name);
    log.push('PASS ' + name + '\n');
    console.log('PASS', name);
  } catch (e) {
    await shot(page, name + '-failed').catch(() => {});
    throw e;
  } finally {
    await page.close();
  }
}

async function card() {
  const reportBytes = await readFile(join(repo, 'out', 'accuracy', 'd139.json'));
  reportSha256 = createHash('sha256').update(reportBytes).digest('hex');
  reportData = JSON.parse(reportBytes.toString('utf8'));
  const { chromium } = createRequire(grader)('playwright');
  const server = spawn(process.execPath, [serverFile], { cwd: temp, stdio: ['ignore', 'pipe', 'pipe'] });
  const stopped = new Promise(done => server.once('close', done));
  let browser;
  try {
    server.stderr.on('data', data => log.push(String(data)));
    await new Promise((accept, reject) => {
      const timeout = setTimeout(() => reject(Error('Static server readiness timeout')), 15000);
      server.once('error', e => { clearTimeout(timeout); reject(e); });
      server.once('exit', code => {
        clearTimeout(timeout);
        if (!server.killed) {
          const message = 'Static server exited ' + code;
          result.errors.push(message);
          reject(Error(message));
        }
      });
      server.stdout.on('data', data => {
        log.push(String(data));
        if (String(data).includes('static server ready')) {
          clearTimeout(timeout);
          accept();
        }
      });
    });
    assert((await fetch(url)).ok);
    browser = await chromium.launch();
    await runCase(browser, 'desktop', 1600, 1000);
    await runCase(browser, 'compact', 1280, 800);
    await runCase(browser, 'phone', 390, 844);
    await runCase(browser, 'narrow', 320, 568);
    // Equivalent CSS viewport and pixel density of 1280x800 at 200% browser zoom.
    await runCase(browser, 'zoom-equivalent-200', 640, 400, 2);
    for (const fault of ['missing', 'malformed', 'wrong-digest']) await runCase(browser, fault, 1280, 800, 1, fault);
  } finally {
    try {
      await browser?.close();
    } finally {
      if (server.exitCode === null && server.signalCode === null) server.kill();
      await stopped;
    }
  }
  assert.deepEqual(result.errors, []);
}

try {
  if (mode === '--existing') existing();
  else await card();
  result.pass = true;
} catch (e) {
  result.pass = false;
  result.failure = e.stack ?? String(e);
  log.push(result.failure + '\n');
  console.error(result.failure);
  process.exitCode ||= 1;
} finally {
  await writeFile(join(temp, 'driver.log'), log.join(''));
  await writeFile(join(temp, 'driver.json'), JSON.stringify(result, null, 2) + '\n');
  console.log('Evidence:', temp);
}
