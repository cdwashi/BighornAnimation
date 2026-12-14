// Run after rebuilding out/. Uses the existing visual QA Playwright installation.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { access, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../', import.meta.url));
const out = join(repo, 'out');
const { chromium } = createRequire(import.meta.url)('../.claude/visual-qa/node_modules/playwright');
const scenario = JSON.parse(await readFile(join(repo, 'data/scenarios/little-bighorn-1876/scenario.json'), 'utf8'));
const temp = await mkdtemp(join(tmpdir(), 'd140-'));
console.log('Evidence', temp);
const results = [];
const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css',
  '.png': 'image/png', '.json': 'application/json', '.geojson': 'application/geo+json' };
const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = resolve(out, '.' + (path === '/' ? '/index.html' : path));
    assert(file.startsWith(out + sep));
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});

// Observe real messages. During rapid reset, release each real reply separately
// so even a fast worker cannot hide stale content behind the final render.
function observeWorker() {
  const qa = window.qa = { requests: [], runs: {}, states: [], errors: [], held: [] };
  window.Worker = class extends Worker {
    postMessage(message, ...args) {
      qa.requests.push(message);
      super.postMessage(message, ...args);
    }
    constructor(...args) {
      super(...args);
      this.addEventListener('message', event => {
        const { type, runId, requestId, scenario, events, state, message } = event.data;
        if (type === 'error') qa.errors.push(message);
        if (type === 'state') qa.states.push({ runId, requestId, tick: state.tick });
        if (type !== 'ready') return;
        qa.runs[runId] = {
          drawsAtReady: qa.draws,
          tick: state.tick, orders: scenario.orders, units: scenario.units.map(u => u.id),
          events: events.filter(e => ['camp-defense-activated', 'leader-killed', 'engagement-state'].includes(e.type)),
        };
        if (qa.hold) {
          event.stopImmediatePropagation();
          qa.held.push(() => this.onmessage(event));
        }
      });
    }
  };
}

const time = tick => new Date((360 + tick) * 30000).toISOString().slice(11, tick % 2 ? 19 : 16);
const leader = id => scenario.leaders.find(l => l.id === id)?.name;
const unit = id => scenario.units.find(u => u.id === id)?.name ??
  scenario.variants.flatMap(v => v.patch.addUnits ?? []).find(u => u.id === id)?.name ?? id;
function expectedOrders(ids) {
  let orders = structuredClone(scenario.orders);
  for (const { id, patch } of scenario.variants) {
    if (!ids.includes(id)) continue;
    orders = orders.filter(o => !patch.removeOrderIds?.includes(o.id)).concat(patch.addOrders ?? []);
    for (const { id, changes } of patch.modifyOrders ?? []) Object.assign(orders.find(o => o.id === id), changes);
  }
  return orders;
}

function expectedRows(run) {
  const decisions = run.orders.map(o => ({
    id: 'order:' + o.id, tick: o.issuedAtMinute * 2, kind: 'ORDER',
    detail: leader(o.issuerLeaderId), to: 'to ' + o.recipientUnitIds.join(', '),
  }));
  const contacts = new Map();
  for (const e of run.events.sort((a, b) => a.tick - b.tick || a.sequence - b.sequence)) {
    if (e.type === 'engagement-state') {
      if (e.engagementId && !contacts.has(e.engagementId)) {
        contacts.set(e.engagementId, {
          id: 'engagement:' + encodeURIComponent(e.engagementId), tick: e.tick,
          label: unit(e.unitId) + (e.targetUnitId ? ' vs. ' + unit(e.targetUnitId) : ''),
          detail: e.engagementState ? 'First state · ' + e.engagementState : 'First engagement state',
        });
      }
      continue;
    }
    const death = e.type === 'leader-killed';
    if (death && !e.leaderId) continue;
    const issuer = death ? leader(e.leaderId) : scenario.leaders.find(l => l.attachedToUnitId === e.unitId)?.name;
    decisions.push({
      id: (death ? 'leader-death:' : 'camp:') + e.sequence, tick: e.tick, kind: 'EMERGENT',
      detail: issuer ?? '', to: 'to ' + e.unitId,
      label: death ? 'Leader killed · ' + (issuer ?? e.leaderId) : 'Camp defense activates · ' + e.unitId,
    });
  }
  const observations = scenario.observationEvents
    .filter(o => !['obs-scouts-pony-herd', 'obs-custer-crows-nest-haze'].includes(o.id))
    .sort((a, b) => a.minute - b.minute).map(o => {
      const observer = o.observerLeaderId ? leader(o.observerLeaderId) : o.observerUnitId && unit(o.observerUnitId);
      return {
        id: 'observation:' + o.id, tick: 2 * o.minute, label: o.target.description,
        detail: 'Historical · ' + (o.observed ? 'seen' : 'not seen') + (observer ? ' · ' + observer : ''),
      };
    });
  return {
    Decisions: decisions.sort((a, b) => a.tick - b.tick),
    Engagements: [...contacts.values()], Observations: observations,
  };
}

async function exercise(page, result) {
  const { width, errors, checks } = result;
  page.setDefaultTimeout(120000);
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(observeWorker);
  await page.goto('http://127.0.0.1:' + server.address().port);
  const loc = s => page.locator(s);
  const shot = async name => {
    const file = width + '-' + name + '.png';
    await page.screenshot({ path: join(temp, file) });
    result.images.push(file);
  };
  const rows = loc('.decision-list button');
  const slider = loc('[aria-label="Simulation time"]');
  const seed = loc('#simulation-seed');
  const key = k => page.keyboard.press(k);
  const category = name => loc('.index-categories').getByRole('button', { name, exact: true });
  const current = loc('.decision-list [aria-current="true"]');
  let runId = 0;
  let expected;
  async function ready(id, tick, ids) {
    await page.waitForFunction(id => window.qa.runs[id] || window.qa.errors.length, id);
    assert.deepEqual(await page.evaluate(() => window.qa.errors), []);
    await loc('.rail-metrics').filter({ hasText: 'Full day' }).waitFor();
    const run = await page.evaluate(id => window.qa.runs[id], id);
    assert.equal(run.tick, tick);
    assert.equal(await seed.inputValue(), '18760600');
    assert.equal(await slider.inputValue(), String(tick));
    assert.equal(await loc('.clock').innerText(), time(tick));
    assert.equal(await current.count(), 0);
    assert.deepEqual(run.orders, expectedOrders(ids));
    assert.equal(run.units.includes('co-c-det'), ids.includes('v-c-company-split'));
    assert.deepEqual(await page.evaluate(() => window.qa.requests.filter(r => r.type === 'init').at(-1)),
      { type: 'init', runId: id, tick, variantIds: ids, seed: 18760600 });
    runId = id;
    expected = expectedRows(run);
    checks.push({ runId, tick, ids, orders: run.orders.length });
  }
  async function read(name) {
    await loc('.decision-list[aria-label="' + name + '"]').waitFor();
    assert.equal(await category(name).getAttribute('aria-pressed'), 'true');
    const items = await rows.evaluateAll(nodes => nodes.map(n => {
      const text = tag => n.querySelector(tag)?.textContent.trim() ?? '';
      return {
        id: n.dataset.decisionId ?? n.dataset.observationId ?? n.dataset.engagementId,
        tick: Number(n.dataset.tick), clock: text('time'), kind: text('b'), label: text('strong'),
        detail: text('span'), to: text('small'),
      };
    }));
    assert.equal(items.length, expected[name].length);
    assert(items.length > 0);
    assert.equal(new Set(items.map(r => r.id)).size, items.length);
    assert.match(await loc('.index-heading span:last-child').textContent(), new RegExp('\\b' + items.length + ' entries'));
    for (const [i, item] of items.entries()) {
      const target = expected[name][i];
      assert(item.label);
      assert.deepEqual(item, { kind: '', to: '', label: item.label, clock: time(target.tick), ...target });
    }
    checks.push({ runId, name, items });
    return items;
  }
  async function focused(target) {
    const info = await target.evaluate(n => {
      const r = n.getBoundingClientRect();
      const style = getComputedStyle(n);
      return {
        focused: document.activeElement === n && n.matches(':focus-visible'),
        reachable: n.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)),
        outline: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2,
      };
    });
    assert.deepEqual(info, { focused: true, reachable: true, outline: true }, String(target));
    result.focusStops++;
  }
  async function navigate(items) {
    for (const [k, i] of [['Tab', 0], ['End', items.length - 1], ['ArrowUp', items.length - 2],
      ['Home', 0], ['ArrowDown', 1]]) {
      await key(k);
      await focused(rows.nth(i));
    }
  }
  const pov = () => page.evaluate(() => [
    document.querySelector('#leader').value,
    document.querySelector('.segmented [aria-pressed=true]').textContent,
    document.querySelector('.viewshed-toggle').getAttribute('aria-checked'),
  ]);
  async function play() {
    const n = await page.evaluate(() => window.qa.states.length);
    await loc('.play').press('Space');
    await page.waitForFunction(n => window.qa.states.length > n &&
      window.qa.requests.some(r => r.type === 'advance'), n);
    assert.equal(await loc('.play').innerText(), 'PAUSE');
    assert.equal(await current.count(), 0);
  }
  const seekSnapshot = () => page.evaluate(() => ({
    seeks: window.qa.requests.filter(r => r.type === 'seek').length,
    states: window.qa.states.length,
  }));
  async function settled(tick, before) {
    await page.waitForFunction(({ tick, before, runId, clock }) => {
      const seeks = window.qa.requests.filter(r => r.type === 'seek');
      const { states } = window.qa;
      const seek = seeks.length > before.seeks ? seeks.at(-1) : undefined;
      const reply = states.length > before.states ? states.at(-1) : undefined;
      return Boolean(seek && reply) &&
        Number.isInteger(seek.requestId) && seek.requestId > 0 &&
        seek.runId === runId && seek.tick === tick &&
        reply.runId === runId && reply.requestId === seek.requestId && reply.tick === tick &&
        document.querySelector('.clock').textContent === clock &&
        document.querySelector('.play').textContent === 'PLAY';
    }, { tick, before, runId, clock: time(tick) });
    const { seeks, states } = await page.evaluate(before => ({
      seeks: window.qa.requests.filter(r => r.type === 'seek').slice(before.seeks),
      states: window.qa.states.slice(before.states),
    }), before);
    assert(seeks.length > 0, 'Expected a new seek request');
    const seek = seeks.at(-1);
    assert(Number.isInteger(seek.requestId) && seek.requestId > 0, 'Expected positive integer seek requestId');
    assert.deepEqual(seek, { type: 'seek', runId, tick, requestId: seek.requestId });
    const reply = states.at(-1);
    assert.deepEqual(reply, { runId, requestId: seek.requestId, tick });
    assert.equal(await slider.inputValue(), String(tick));
    assert.equal(await slider.getAttribute('aria-valuetext'), time(tick));
  }
  async function jump(item, issuer, playing = false) {
    const target = rows.nth(expected[await loc('.decision-list').getAttribute('aria-label')].findIndex(r => r.id === item.id));
    if (playing) await play();
    const before = await pov();
    const beforeSeek = await seekSnapshot();
    if (playing) await target.click();
    else await target.press('Enter');
    await settled(item.tick, beforeSeek);
    assert.equal(await current.count(), 1);
    assert.equal(await target.getAttribute('aria-current'), 'true');
    const after = await pov();
    assert.deepEqual(after, issuer ? [issuer, 'belief', 'true'] : before);
    if (after[2] === 'true') {
      await loc('.viewshed-overlay[data-current-tick="' + item.tick + '"][data-mix="1"]').waitFor();
    }
    checks.push({ runId, jump: item.id, playing, before, after, tick: item.tick });
  }
  await ready(1, 1520, []);
  await loc('.index-heading').press('Enter');
  const decisions = await read('Decisions');
  assert.equal(decisions.length, 29);
  const cooke = decisions.find(r => r.id === 'order:martini-msg');
  assert.equal(cooke.label, 'Cooke note: come on — be quick — bring packs');
  assert.equal(cooke.clock, '14:35');
  assert.deepEqual(decisions.filter(r => r.tick === 1390).map(r => r.id), ['order:martini-msg', 'order:reno-charge']);
  await shot('decisions');
  for (const name of ['Decisions', 'Engagements', 'Observations']) {
    await key('Tab');
    await focused(category(name));
  }
  for (let i = 0; i < decisions.length; i++) {
    await key('Tab');
    await focused(rows.nth(i));
  }
  await key('Home');
  await focused(rows.first());
  await jump(decisions[0], 'custer');
  const beforeSeek = await seekSnapshot();
  await slider.press('ArrowRight');
  await settled(1, beforeSeek);
  assert.equal(await current.count(), 0);
  await jump(cooke, 'custer', true);
  await shot('cooke');
  await jump(decisions.find(r => r.id === 'order:reno-charge'), 'reno');
  await key('ArrowUp');
  await focused(rows.nth(decisions.indexOf(cooke)));
  await jump(cooke, 'custer');
  await shot('cooke-keyboard');
  const camp = decisions.find(r => r.id.startsWith('camp:'));
  await jump(camp, scenario.leaders.find(l => l.name === camp.detail)?.id);
  await loc('.segmented button').filter({ hasText: 'split' }).click();
  await loc('.viewshed-toggle').click();
  await category('Observations').press('Enter');
  const observations = await read('Observations');
  assert.equal(observations.length, 12);
  await navigate(observations);
  await jump(observations[1], null, true);
  await shot('observations');
  await category('Engagements').press('Space');
  const contacts = await read('Engagements');
  await key('Tab');
  await focused(category('Observations'));
  await navigate(contacts);
  const odd = contacts.find(r => r.tick % 2);
  assert(odd, 'Expected a first engagement at a half-minute');
  // Record canvas coordinates on each redraw so both viewport sizes use real
  // pointer hits, including clustered units and the two clipped map halves.
  const map = loc('.battle-map');
  await map.evaluate(canvas => {
    const ctx = canvas.getContext('2d');
    const { setTransform, rect, arc } = ctx;
    window.qa.pointerEvents = 0;
    const countPointer = () => { window.qa.pointerEvents++; };
    canvas.addEventListener('pointermove', countPointer);
    canvas.addEventListener('pointerleave', countPointer);
    window.qa.restoreMap = () => {
      canvas.removeEventListener('pointermove', countPointer);
      canvas.removeEventListener('pointerleave', countPointer);
      Object.assign(ctx, { setTransform, rect, arc });
    };
    window.qa.draws = 0;
    let half;
    ctx.setTransform = function (...args) {
      window.qa.draws++;
      window.qa.drawClock = document.querySelector('.clock').textContent;
      window.qa.points = { unit: [], engagement: [] };
      half = undefined;
      return setTransform.apply(this, args);
    };
    ctx.rect = function (x, y, w, h) {
      if (w === canvas.clientWidth / 2) half = x;
      if (w === 10 && h === 10 && (half === undefined ||
          (x + 5 >= half && x + 5 < half + canvas.clientWidth / 2))) {
        window.qa.points.unit.push({ x: x + 5, y: y + 5 });
      }
      return rect.call(this, x, y, w, h);
    };
    ctx.arc = function (x, y, radius, ...args) {
      if (radius === 3.3) window.qa.points.engagement.push({ x, y });
      return arc.call(this, x, y, radius, ...args);
    };
  });
  await jump(odd, null, true);
  await shot('engagements');

  async function hoverDetail(kind) {
    await page.waitForFunction(kind =>
      window.qa.drawClock === document.querySelector('.clock').textContent &&
      window.qa.points[kind].length > 0, kind);
    const position = await map.evaluate((canvas, kind) => {
      const { left, top } = canvas.getBoundingClientRect();
      const points = window.qa.points;
      return points[kind].find(({ x, y }) =>
        document.elementFromPoint(left + x, top + y) === canvas &&
        (kind === 'engagement' || points.engagement.every(p => Math.hypot(p.x - x, p.y - y) > 13)));
    }, kind);
    assert(position, 'Expected a reachable ' + kind + ' marker');
    await page.mouse.move(0, 0);
    await map.hover({ position });
    await loc('.unit-tooltip[data-' + kind + '-id]').waitFor({ timeout: 5000 });
  }
  for (const [kind, arrow, tick] of [
    ['engagement', 'ArrowRight', odd.tick + 1],
    ['unit', 'ArrowLeft', odd.tick],
  ]) {
    await slider.focus();
    await hoverDetail(kind);
    const beforeHoverSeek = await seekSnapshot();
    await key(arrow);
    await settled(tick, beforeHoverSeek);
    assert.equal(await loc('.unit-tooltip').count(), 0, kind + ' details survived keyboard seek');
    checks.push({ runId, clearedHover: kind, tick });
  }
  const leaderSelect = loc('#leader');
  const leaderBefore = await leaderSelect.inputValue();
  assert(leaderBefore, 'Expected an active observer before leader-change hover check');
  const leaderArrow = leaderBefore === scenario.leaders.at(-1).id ? 'ArrowUp' : 'ArrowDown';
  const realityMode = loc('.segmented button').filter({ hasText: 'reality' });
  const splitMode = loc('.segmented button').filter({ hasText: 'split' });
  const original = await pov();
  assert.equal(original[1], 'split');

  // Keep the pointer over the same marker until the original POV is painted
  // again. Moving away earlier could discard a merely hidden tooltip.
  async function roundTrip(kind, trigger) {
    const changeLeader = trigger === 'leader';
    await (changeLeader ? leaderSelect : realityMode).focus();
    await hoverDetail(kind);
    const start = await page.evaluate(() => ({
      draws: window.qa.draws, pointerEvents: window.qa.pointerEvents,
    }));
    async function redraw(draws, returning) {
      await page.waitForFunction(({ draws, returning, changeLeader, leaderBefore, clock }) => {
        const qa = window.qa;
        const leader = document.querySelector('#leader').value;
        const mode = document.querySelector('.segmented [aria-pressed="true"]')?.textContent;
        return (changeLeader && !returning ? leader !== '' && leader !== leaderBefore : leader === leaderBefore) &&
          mode === (changeLeader || returning ? 'split' : 'reality') &&
          qa.draws > draws && qa.drawClock === clock && qa.points.unit.length > 0;
      }, { draws, returning, changeLeader, leaderBefore, clock: time(odd.tick) });
      assert.equal(await slider.inputValue(), String(odd.tick));
      assert.equal(await loc('.unit-tooltip, .encounter-tooltip').count(), 0,
        kind + ' details ' + (returning ? 'returned after ' : 'survived ') + trigger + ' change');
      const state = await page.evaluate(() => ({
        draws: window.qa.draws, pointerEvents: window.qa.pointerEvents,
        leader: document.querySelector('#leader').value,
        mode: document.querySelector('.segmented [aria-pressed="true"]').textContent,
      }));
      assert.equal(state.pointerEvents, start.pointerEvents, 'Pointer moved or left the map');
      return state;
    }
    await key(changeLeader ? leaderArrow : 'Enter');
    const away = await redraw(start.draws, false);
    if (changeLeader) {
      await key(leaderArrow === 'ArrowDown' ? 'ArrowUp' : 'ArrowDown');
    } else {
      await key('Tab');
      await key('Tab');
      await focused(splitMode);
      await key('Enter');
    }
    const back = await redraw(away.draws, true);
    assert.deepEqual(await pov(), original);
    await shot(trigger + '-' + kind + '-return');
    await hoverDetail(kind);
    checks.push({ runId, clearedHover: kind, trigger, tick: odd.tick, start, away, back, recovered: true });
  }
  for (const kind of ['unit', 'engagement']) {
    await roundTrip(kind, 'leader');
    await roundTrip(kind, 'mode');
  }

  const ids = [];
  let retained = odd.tick;
  for (const [id, order, issuer] of [
    ['v-c-company-split', 'yates-ford-b-probe', 'custer'],
    ['v-mtc-crossing', 'yates-ford-b-probe', 'custer'],
    ['v-weir-ordered', 'weir-advance', 'reno'],
    ['v-reno-holds-timber', 'reno-hold-timber', 'reno'],
    ['v-benteen-prompt', 'martini-msg', 'custer'],
  ]) {
    ids.push(id);
    const checkbox = loc('.variant-option input').nth(scenario.variants.findIndex(v => v.id === id));
    let pointerBeforeRerun;
    if (ids.length === 1) {
      await checkbox.focus();
      await hoverDetail('engagement');
      pointerBeforeRerun = await page.evaluate(() => window.qa.pointerEvents);
      await key('Space');
    } else {
      await checkbox.check();
    }
    await ready(runId + 1, retained, [...ids]);
    if (ids.length === 1) {
      // The retained clock is identical across runs. Only count points from
      // a canvas draw that began after this run's ready message.
      await page.waitForFunction(runId => {
        const qa = window.qa;
        return qa.draws > qa.runs[runId].drawsAtReady &&
          qa.drawClock === document.querySelector('.clock').textContent &&
          qa.points.unit.length > 0;
      }, runId);
      const draw = await page.evaluate(runId => ({
        drawsAtReady: window.qa.runs[runId].drawsAtReady,
        draws: window.qa.draws, units: window.qa.points.unit.length,
        clock: window.qa.drawClock, pointerEvents: window.qa.pointerEvents,
      }), runId);
      assert(draw.draws > draw.drawsAtReady && draw.units > 0);
      assert.equal(draw.clock, time(retained));
      assert.equal(draw.pointerEvents, pointerBeforeRerun, 'Pointer moved or left the map during rerun');
      assert.equal(await loc('.unit-tooltip, .encounter-tooltip').count(), 0, 'engagement details survived keyboard rerun');
      await shot('rerun-redraw');
      await hoverDetail('unit');
      checks.push({ runId, clearedHover: 'engagement', trigger: 'rerun', tick: retained, draw, recovered: true });
      await page.evaluate(() => { window.qa.restoreMap(); });
      await read('Engagements');
      await category('Decisions').click();
    }
    const items = await read('Decisions');
    const target = items.find(r => r.id === 'order:' + order);
    if (id === 'v-mtc-crossing') assert.match(target.label, /^charge · /);
    await jump(target, issuer);
    retained = target.tick;
    await shot(id);
  }

  // Keep both responses behind a gate until the user has requested reset.
  await page.evaluate(() => { window.qa.hold = true; });
  await seed.selectOption('18760649');
  await loc('.reset-baseline').click();
  await page.waitForFunction(() => window.qa.held.length === 2 || window.qa.errors.length);
  assert.deepEqual(await page.evaluate(() => window.qa.errors), []);
  assert.deepEqual(await page.evaluate(() => window.qa.requests.filter(r => r.type === 'init').slice(-2)), [
    { type: 'init', runId: runId + 1, tick: retained, seed: 18760649, variantIds: ids },
    { type: 'init', runId: runId + 2, tick: retained, seed: 18760600, variantIds: [] },
  ]);
  async function pending() {
    assert.equal(await rows.count(), 0);
    assert.equal(await loc('.event-marks i').count(), 0);
    assert.equal(await loc('.viewshed-overlay, .unit-tooltip').count(), 0);
    assert.equal(await loc('.losses-heading b').textContent(), '…');
    assert.equal(await loc('.destroyed-roster').textContent(), 'Destroyed: pending');
    assert(await loc('.play').isDisabled() && await slider.isDisabled() && await loc('#leader').isDisabled());
    assert.match(await loc('.rail-metrics').textContent(), /Loading/);
    assert.equal(await seed.inputValue(), '18760600');
    assert.equal(await loc('.variant-option input:checked').count(), 0);
  }
  await pending();
  await page.evaluate(async () => {
    window.qa.held.shift()();
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await pending();
  await shot('stale-rejected');
  await page.evaluate(() => { window.qa.held.shift()(); window.qa.hold = false; });
  await ready(runId + 2, retained, []);
  await loc('.viewshed-overlay[data-current-tick="' + retained + '"][data-mix="1"]').waitFor();
  assert.deepEqual(await read('Decisions'), decisions);
  await category('Engagements').click();
  assert.deepEqual(await read('Engagements'), contacts);
  await category('Observations').click();
  assert.deepEqual(await read('Observations'), observations);
  await shot('reset');
  assert.deepEqual(errors, []);
  assert.equal(await loc('.rail-metrics .error').count(), 0);
}

let browser;
try {
  await access(join(out, 'index.html'));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  browser = await chromium.launch();
  for (const [width, height] of [[1280, 800], [1600, 1000]]) {
    const result = { width, height, checks: [], errors: [], images: [], focusStops: 0 };
    results.push(result);
    const page = await browser.newPage({ viewport: { width, height } });
    try {
      await exercise(page, result);
      result.passed = true;
      console.log('PASS', width, height, result.checks.length, 'check groups', result.focusStops, 'focus stops');
    } catch (error) {
      process.exitCode = 1;
      result.passed = false;
      result.failure = error.stack;
      console.error('FAIL', width, height, error);
      await page.screenshot({ path: join(temp, width + '-failure.png') }).catch(() => {});
    } finally {
      result.trace = await page.evaluate(() => {
        const { requests, states, errors } = window.qa;
        return { requests, states, errors };
      }).catch(() => null);
      await page.close();
    }
  }
} finally {
  await browser?.close();
  server.close();
  await writeFile(join(temp, 'results.json'), JSON.stringify(results, null, 2) + '\n');
}
