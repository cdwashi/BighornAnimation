// Run with node scripts/d142-visual.mjs after rebuilding out/.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { access, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
// An optional export path lets the live preview keep serving its own out/.
const out = process.argv[2] ? resolve(process.argv[2]) : join(repo, 'out');
const { chromium } = createRequire(import.meta.url)('../.claude/visual-qa/node_modules/playwright');
const temp = await mkdtemp(join(tmpdir(), 'd142-'));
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

// Installed before hydration. Keep the actual worker payload separate from the
// application, and put requests, replies and paints on one monotonic timeline.
function observe() {
  const qa = window.qa = { seq: 0, requests: [], replies: [], errors: [], pointer: {} };
  for (const type of ['pointermove', 'pointerup']) {
    document.addEventListener(type, event => {
      const el = event.target;
      if (!(el instanceof HTMLCanvasElement) || !el.matches('.battle-map')) return;
      const r = el.getBoundingClientRect();
      qa.pointer[type] = {
        seq: ++qa.seq, pointerType: event.pointerType,
        clientX: event.clientX, clientY: event.clientY,
        x: event.clientX - r.left, y: event.clientY - r.top,
      };
    }, true);
  }
  window.Worker = class extends Worker {
    postMessage(message, ...args) {
      qa.requests.push({ ...message, seq: ++qa.seq });
      super.postMessage(message, ...args);
    }
    constructor(...args) {
      super(...args);
      this.addEventListener('message', event => {
        const { type, runId, requestId, state, scenario, message } = event.data;
        if (type === 'error') qa.errors.push(message);
        if (!state) return;
        const reply = { type, runId, requestId, tick: state.tick, seq: ++qa.seq };
        qa.replies.push(reply);
        if (scenario) {
          const { leaders, sides, units, variants, orders } = scenario;
          qa.scenario = { leaders, sides, units, variants: variants.map(v => v.id),
            yates: orders.find(o => o.id === 'yates-ford-b-probe').recipientUnitIds };
        }
        const { units, leaders, believedPictures, engagements, couriers } = state;
        const ids = new Set([...units, ...couriers].map(u => u.id));
        const contacts = engagements.filter(e => e.active && e.unitIds.every(id => ids.has(id))).map(e => e.id);
        qa.snapshot = { reply, leaders, believedPictures, contacts, units: units.map(u => ({
          id: u.id, unitIndex: u.unitIndex, endState: u.endState, morale: u.moraleState,
          strength: Math.round(u.strengthAvailable) + ' / ' + Math.round(u.strengthTotal),
        })) };
      });
    }
  };

  const proto = CanvasRenderingContext2D.prototype;
  const { setTransform, drawImage } = proto;
  proto.drawImage = function (...args) {
    const result = drawImage.apply(this, args);
    if (this.canvas.matches('.battle-map')) qa.frame.terrain = args.slice(1);
    return result;
  };
  proto.setTransform = function (...args) {
    const result = setTransform.apply(this, args);
    const canvas = this.canvas;
    if (!canvas.matches('.battle-map')) return result;
    const { clientWidth: width, clientHeight: height } = canvas;
    const frame = qa.frame = {
      seq: ++qa.seq, width, height, clock: document.querySelector('.clock').textContent,
      leader: document.querySelector('#leader').value,
      mode: document.querySelector('.segmented [aria-pressed=true]').textContent,
      markers: [], clips: [], engagements: [],
    };
    // Trace only this canvas. Track the active clip through nested save/restore.
    const stack = [];
    let pane = 'full';
    let box, circle, line;
    this.save = function () { stack.push(pane); proto.save.call(this); };
    this.restore = function () { pane = stack.pop(); proto.restore.call(this); };
    this.beginPath = function () {
      box = circle = line = undefined;
      proto.beginPath.call(this);
    };
    this.rect = function (x, y, w, h) {
      box = { x, y, w, h };
      proto.rect.call(this, x, y, w, h);
    };
    this.clip = function (...args) {
      pane = box?.x === 0 ? 'reality' : 'belief';
      frame.clips.push(box);
      proto.clip.apply(this, args);
    };
    this.arc = function (x, y, r, start, end, ...args) {
      circle = { x, y, r, start, end };
      proto.arc.call(this, x, y, r, start, end, ...args);
    };
    this.moveTo = function (x, y) {
      line = { x, y };
      proto.moveTo.call(this, x, y);
    };
    this.lineTo = function (x, y) {
      if (line && !line.to) line.to = { x, y };
      proto.lineTo.call(this, x, y);
    };
    this.stroke = function (...args) {
      proto.stroke.apply(this, args);
      const color = this.strokeStyle;
      const alpha = +this.globalAlpha.toFixed(2);
      if (alpha === 0.74 || alpha === 0.46) frame.contours = true;
      if (circle?.r === 3.3) frame.engagements.push(circle);
      if (alpha !== 0.94 && alpha !== 0.4) return;
      const marker = { pane, color, ghost: alpha === 0.4 };
      if (box?.w === 10 && box.h === 10) {
        frame.markers.push({ ...marker, shape: 'square', x: box.x + 5, y: box.y + 5 });
      } else if (circle?.r === 5) {
        frame.markers.push({ ...marker, shape: 'terminal', x: circle.x, y: circle.y });
      } else if (line?.to && Math.abs(line.to.x - line.x - 6) < 1e-6 &&
          Math.abs(line.to.y - line.y - 6) < 1e-6) {
        frame.markers.push({ ...marker, shape: 'diamond', x: line.x, y: line.to.y });
      }
    };
    return result;
  };
}

const clock = tick => new Date((360 + tick) * 30000).toISOString().slice(11, tick % 2 ? 19 : 16);
const samePoint = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < 0.001;

const modes = ['reality', 'belief', 'split'];
const trio = ['co-e', 'co-f', 'co-i'];
const variant = 'v-c-company-split';
// Independent expectations for the four companies without a scenario leader ID.
const roster = { 'co-c': 'Capt. Thomas Custer', 'co-e': '1Lt Algernon Smith',
  'co-g': '1Lt Donald McIntosh', 'co-k': '1Lt Edward Godfrey', 'co-c-det': 'Unknown' };
const contingents = {
  'co-a': 'Reno', 'co-g': 'Reno', 'co-m': 'Reno',
  'co-h': 'Benteen', 'co-d': 'Benteen', 'co-k': 'Benteen',
  'co-c': 'Custer', 'co-e': 'Custer', 'co-f': 'Custer', 'co-i': 'Custer', 'co-l': 'Custer',
  'co-b': 'Packs', 'co-c-det': 'Custer',
};

// Each clip receives a complete id-sorted draw list. Reconstruct the allowed
// list from the worker picture before considering which centers are in bounds.
function inspectMap(frame, scenario, state) {
  const { width, height, mode, leader, markers, clips } = frame;
  const split = mode === 'split';
  const half = width / 2;
  assert.deepEqual(clips, split ? [
    { x: 0, y: 0, w: half, h: height }, { x: half, y: 0, w: half, h: height },
  ] : []);
  const side = scenario.leaders.find(l => l.id === leader).sideId;
  const own = unit => scenario.units[unit.unitIndex].sideId === side;
  const picture = state.believedPictures[side];
  const panes = [];
  const targets = [];
  for (const view of split ? ['reality', 'belief'] : [mode]) {
    const reality = view === 'reality';
    const visible = state.units.filter(u => reality || own(u) || picture?.[u.id])
      .sort((a, b) => a.id.localeCompare(b.id));
    const drawn = markers.filter(m => m.pane === (split ? view : 'full'));
    assert.equal(drawn.length, visible.length, view + ' marker count');
    panes.push({ view, shown: drawn.length, hidden: state.units.length - drawn.length,
      ghosts: drawn.filter(m => m.ghost).length });
    for (const [i, unit] of visible.entries()) {
      const source = scenario.units[unit.unitIndex];
      const marker = drawn[i];
      const enemyBelief = !reality && !own(unit);
      assert.equal(unit.id, source.id);
      assert.equal(marker.color, scenario.sides.find(s => s.id === source.sideId).color, unit.id);
      assert.equal(marker.ghost, enemyBelief && picture[unit.id].status === 'lastKnown', unit.id);
      assert.equal(marker.shape, unit.endState === 'DESTROYED' ? 'terminal' :
        source.sideId === 'us-7th-cavalry' ? 'square' : 'diamond', unit.id);
      const { x, y } = marker;
      const inside = x >= 0 && x < width && y >= 0 && y < height && (!split || (x < half) === reality);
      targets.push({ ...marker, id: unit.id, view, inside, enemyBelief });
    }
  }
  return { panes, targets };
}

function target(map, id) {
  const hits = map.targets.filter(m => m.id === id && m.inside);
  assert.equal(hits.length, 1, id + ' must have one in-clip center');
  return hits[0];
}

// Hit testing alone misses pointer-transparent overlays. Also look for
// cavalry ink within the 10px glyph on the composited screenshot.
function visiblePixels(png, center) {
  let count = 0;
  for (let y = Math.floor(center.y) - 4; y <= Math.floor(center.y) + 4; y++) {
    for (let x = Math.floor(center.x) - 4; x <= Math.floor(center.x) + 4; x++) {
      const i = 4 * (y * png.width + x);
      const [r, g, b] = png.data.subarray(i, i + 3);
      if (b - r > 60 && b - g > 30) count++;
    }
  }
  return count;
}

function readTooltip(el) {
  const rect = el.getBoundingClientRect();
  const stage = document.querySelector('.map-stage').getBoundingClientRect();
  const fields = Object.fromEntries([...el.querySelectorAll('dt')].map(dt =>
    [dt.textContent.trim(), dt.nextElementSibling.textContent.trim()]));
  const left = document.querySelector('.left-rail').getBoundingClientRect().right;
  const right = document.querySelector('.parameters-panel').getBoundingClientRect().left;
  const overflow = [...el.querySelectorAll('strong, span, b, dt, dd, p')].filter(item => {
    const r = item.getBoundingClientRect();
    return !r.width || !r.height || r.left < rect.left || r.right > rect.right ||
      r.top < rect.top || r.bottom > rect.bottom || item.scrollWidth > item.clientWidth + 1;
  }).map(item => item.textContent);
  return {
    id: el.dataset.unitId, contact: el.dataset.engagementId,
    ghost: el.classList.contains('ghost-tooltip'),
    title: el.querySelector('strong').textContent, text: el.innerText, fields, overflow,
    rect: rect.toJSON(), inside: rect.left >= Math.max(left, stage.left) && rect.top >= Math.max(0, stage.top) &&
      rect.right <= Math.min(right, stage.right) && rect.bottom <= Math.min(innerHeight, stage.bottom) &&
      el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1,
  };
}

async function exercise(page, result, baseline) {
  const { width, height, focused, errors, checks } = result;
  const prefix = width + '-';
  page.setDefaultTimeout(120000);
  page.on('pageerror', error => errors.push(String(error)));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.addInitScript(observe);
  const slider = page.locator('[aria-label="Simulation time"]');
  const canvas = page.locator('.battle-map');
  const tooltip = page.locator('[role="tooltip"]');
  const sequence = () => page.evaluate(() => window.qa.seq);
  const settle = () => page.evaluate(() => new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const shot = name => page.screenshot({ path: join(temp, prefix + name + '.png') });
  let tick = 1722, mode = 'reality', leader = 'custer', runId = 0;
  let request, state, scenario, frame, map;

  async function paint(after, expectedWidth) {
    await page.waitForFunction(({ after, time, mode, leader, expectedWidth }) => {
      const { frame: f, errors } = window.qa;
      return errors.length || (f?.seq > after && f.terrain && f.contours && f.markers.length &&
        f.mode === mode && f.leader === leader && f.clock === time &&
        (!expectedWidth || f.width === expectedWidth));
    }, { after, time: clock(tick), mode, leader, expectedWidth });
    await settle();
    const current = await page.evaluate(() => {
      const { frame, snapshot, requests, errors } = window.qa;
      return { frame, reply: snapshot.reply, request: requests.findLast(r => r.type !== 'viewshed'), errors };
    });
    assert.deepEqual(current.errors, []);
    assert.deepEqual(current.request, request);
    assert.deepEqual(current.reply, state.reply);
    frame = current.frame;
    assert(frame.seq > after && frame.seq > state.reply.seq && frame.terrain && frame.contours);
    if (expectedWidth) assert.equal(frame.width, expectedWidth);
    assert.equal(frame.mode, mode);
    assert.equal(frame.leader, leader);
    assert.equal(frame.clock, clock(tick));
    assert.equal(await page.locator('#leader').inputValue(), leader);
    assert.equal(await slider.inputValue(), String(tick));
    assert.equal(await slider.getAttribute('aria-valuetext'), clock(tick));
    assert.equal(await page.locator('.play').textContent(), 'PLAY');
    map = inspectMap(frame, scenario, state);
  }

  async function snapshot(before, type, variantIds = []) {
    if (type === 'init') runId++;
    await page.waitForFunction(({ before, type, runId, tick }) => {
      const { requests, snapshot, errors } = window.qa;
      const r = requests.findLast(r => r.type !== 'viewshed');
      const s = snapshot?.reply;
      return errors.length || (r?.seq > before && r.type === type && r.tick === tick && r.runId === runId &&
        s?.seq > r.seq && s.runId === runId && s.tick === tick &&
        (type === 'init' ? s.type === 'ready' : s.type === 'state' &&
          Number.isInteger(r.requestId) && r.requestId > 0 && s.requestId === r.requestId));
    }, { before, type, runId, tick });
    const payload = await page.evaluate(() => {
      const { requests, snapshot, scenario, errors } = window.qa;
      return { request: requests.findLast(r => r.type !== 'viewshed'), snapshot, scenario, errors };
    });
    assert.deepEqual(payload.errors, []);
    request = payload.request;
    state = payload.snapshot;
    scenario = payload.scenario;
    if (type === 'init') {
      assert.equal(request.seed, 18760600);
      assert.equal(await page.locator('#simulation-seed').inputValue(), '18760600');
      assert.deepEqual(request.variantIds, variantIds);
      assert.equal(scenario.units.some(u => u.id === 'co-c-det'), variantIds.includes(variant));
      assert.equal(scenario.yates.includes('co-c-det'), variantIds.includes(variant));
    }
    await paint(state.reply.seq);
    result.moves.push({ before, request, reply: state.reply, draw: frame.seq });
  }

  async function change(nextMode, nextLeader = leader) {
    if (nextLeader !== leader) {
      const before = await sequence();
      leader = nextLeader;
      await page.locator('#leader').selectOption(leader);
      await paint(before);
    }
    if (nextMode !== mode) {
      const before = await sequence();
      mode = nextMode;
      await page.locator('.segmented button').filter({ hasText: mode }).click();
      await paint(before);
    }
  }

  async function pan(dx, dy) {
    if (!dx && !dy) return;
    const before = await sequence();
    const x = frame.width / 2, y = Math.floor(frame.height / 2);
    const [left, top] = frame.terrain;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy);
    await page.mouse.up();
    await paint(before);
    assert(samePoint({ x: left + dx, y: top + dy }, { x: frame.terrain[0], y: frame.terrain[1] }));
  }

  async function resetView() {
    const before = await sequence();
    await page.locator('.map-tools button').filter({ hasText: 'Reset view' }).click();
    await paint(before);
  }

  async function point(marker) {
    const center = await canvas.evaluate((el, { x, y }) => {
      const r = el.getBoundingClientRect();
      x += r.left;
      y += r.top;
      return { x, y, clear: document.elementFromPoint(x, y) === el };
    }, marker);
    assert(center.clear, prefix + tick + ' ' + mode + ' covered center ' + (marker.id ?? marker.x + ',' + marker.y));
    return center;
  }

  async function read() {
    await tooltip.waitFor({ timeout: 5000 });
    await settle();
    const tip = await tooltip.evaluate(readTooltip);
    assert(tip.inside, 'Clipped tooltip ' + JSON.stringify(tip));
    assert.deepEqual(tip.overflow, [], 'Overflow within ' + tip.title);
    return tip;
  }

  function verifyUnitTooltip(marker, tip) {
    const { id, enemyBelief, ghost } = marker;
    const unit = state.units.find(u => u.id === id);
    const source = scenario.units[unit.unitIndex];
    assert.equal(tip.id, id, prefix + (focused ? 'focused-' : '') + tick + ' ' + mode + ' ' + id + ' got ' + tip.title);
    assert.equal(tip.title, source.name);
    if (contingents[id] && !enemyBelief && !ghost) {
      const commander = roster[id] ?? scenario.leaders.find(l => l.id === source.commandingLeaderId)?.name;
      assert(commander, 'Missing expectation for ' + id);
      assert.match(tip.text, /scenario assignment/i);
      assert.equal(tip.fields.Commander, commander, id);
      assert.equal(tip.fields.Contingent, contingents[id], id);
      assert.equal(tip.fields.Morale, unit.morale.toLowerCase());
      assert.equal(tip.fields.Strength, unit.strength);
      assert(tip.text.includes(commander) && tip.text.includes(contingents[id]), 'Assignment not visible');
      assert.equal(tip.ghost, false, id);
      assert.doesNotMatch(tip.text, /last seen/i);
    } else {
      assert(!('Commander' in tip.fields || 'Contingent' in tip.fields));
      assert.doesNotMatch(tip.text, /scenario assignment|commander|contingent/i);
      assert.equal(tip.ghost, Boolean(ghost), id);
      if (ghost) assert.match(tip.text, /last seen/i);
      else assert.doesNotMatch(tip.text, /last seen/i);
    }
  }

  async function hover(marker, image, { keep = false } = {}) {
    const center = await point(marker);
    await page.mouse.move(center.x, center.y);
    const tip = await read();
    verifyUnitTooltip(marker, tip);
    if (image) await shot(image);
    if (!keep) await clear();
    return { marker, center, tip };
  }

  async function touchTap(marker, image) {
    const center = await point(marker);
    const tapPoint = { x: Math.round(center.x), y: Math.round(center.y) };
    await page.touchscreen.tap(tapPoint.x, tapPoint.y);
    const tip = await read();
    verifyUnitTooltip(marker, tip);
    if (image) await shot(image);
    return { marker, center: tapPoint, tip };
  }

  async function clear() {
    await page.mouse.move(0, 0);
    await tooltip.waitFor({ state: 'detached', timeout: 5000 });
  }

  async function verifyFrame() {
    const current = await page.evaluate(() => {
      const { snapshot, frame, errors } = window.qa;
      return { reply: snapshot.reply, seq: frame.seq, errors };
    });
    assert.deepEqual(current, { reply: state.reply, seq: frame.seq, errors: [] });
    assert.deepEqual(errors, []);
  }

  async function matrix(stage) {
    for (const next of modes) {
      await change(next);
      await clear();
      const name = stage + '-' + tick + '-' + mode;
      const check = { name, request, reply: state.reply, draw: frame.seq, terrain: frame.terrain,
        panes: map.panes, centers: [], hovers: [] };
      checks.push(check);
      const png = PNG.sync.read(await shot(name));
      for (const id of trio) {
        const marker = target(map, id);
        assert.equal(marker.shape, 'square', id);
        assert.equal(marker.ghost, false);
        const center = await point(marker);
        const pixels = visiblePixels(png, center);
        check.centers.push({ id, center, pixels });
        assert(pixels > 0, name + ' no visible pixels for ' + id);
        if (stage === 'focus' || id === 'co-i') {
          const capture = tick === 1724 && (stage === 'focus' ? id === 'co-f' : mode === 'reality');
          check.hovers.push(await hover(marker, capture ? name + '-' + id : undefined));
        }
      }
      if (stage === 'default') {
        baseline.set(name, { terrain: frame.terrain, units: state.units, centers: check.centers });
      } else {
        const original = baseline.get('default-' + tick + '-' + mode);
        assert.deepEqual(state.units, original.units, 'Different simulation state for ' + name);
        if (stage === 'reset') {
          assert.deepEqual(frame.terrain, original.terrain);
          assert.deepEqual(check.centers.map(c => c.center), original.centers.map(c => c.center));
        } else {
          assert(Math.abs(frame.terrain[2] / original.terrain[2] - 5) < 1e-6, 'Expected 5x focus');
        }
      }
      await verifyFrame();
    }
  }

  async function evalHitsAt(actual) {
    return await canvas.evaluate((el, { targets, engagements, contacts, actual, mode }) => {
      const r = el.getBoundingClientRect();
      const split = mode === 'split';
      const half = el.clientWidth / 2;
      const pane = split ? (actual.x < half ? 'reality' : 'belief') : mode;
      const onGlyph = (p, m) => {
        const dx = Math.abs(p.x - m.x);
        const dy = Math.abs(p.y - m.y);
        switch (m.shape) {
          case 'square': return Math.max(dx, dy) <= 5;
          case 'diamond': return dx + dy <= 6;
          case 'terminal': return Math.hypot(dx, dy) <= 5;
        }
        return false;
      };
      const nearest = (p, hits, radius) => {
        let closest;
        let best = radius;
        for (const hit of hits) {
          const d = Math.hypot(hit.x - p.x, hit.y - p.y);
          // Deterministic paint-order tie-break: last painted wins when distances tie.
          if (d <= best) {
            closest = { ...hit, distance: d };
            best = d;
          }
        }
        return closest;
      };
      const markers = targets.flatMap((m, i) => {
        if (!m.inside) return [];
        if (split && m.view !== pane) return [];
        const distance = Math.hypot(m.x - actual.x, m.y - actual.y);
        const visible = document.elementFromPoint(r.left + m.x, r.top + m.y) === el;
        return visible && distance <= 12
          ? [{ ...m, index: i, distance, onGlyph: onGlyph(actual, m) }] : [];
      });
      const encounters = engagements.flatMap((e, i) => {
        const distance = Math.hypot(e.x - actual.x, e.y - actual.y);
        const visible = document.elementFromPoint(r.left + e.x, r.top + e.y) === el;
        const samePane = !split || (e.x < half) === (actual.x < half);
        return visible && distance <= 11
          ? [{ id: contacts[i], x: e.x, y: e.y, distance, index: i, samePane }] : [];
      });
      const glyph = nearest(actual, markers.filter(m => m.onGlyph), 12);
      const marker = glyph ?? nearest(actual, markers, 12);
      const encounter = nearest(actual, encounters, 11);
      const samePaneEncounter = nearest(actual, encounters.filter(e => e.samePane), 11);
      const coincident = encounter
        ? encounters.filter(e => Math.hypot(e.x - encounter.x, e.y - encounter.y) < 1e-6) : [];
      const tied = encounter
        ? encounters.filter(e => Math.abs(e.distance - encounter.distance) < 1e-9) : [];
      return {
        pane, markers, encounters, glyph, marker, encounter, samePaneEncounter, coincident, tied,
        hover: glyph ? { kind: 'unit', target: glyph }
          : encounter ? { kind: 'engagement', target: encounter }
            : marker ? { kind: 'unit', target: marker } : null,
        press: encounter ? { kind: 'engagement', target: encounter }
          : marker ? { kind: 'unit', target: marker } : null,
      };
    }, { targets: map.targets, engagements: frame.engagements, contacts: state.contacts, actual, mode });
  }

  // Preserve both interactions at the same overlapping point. Hover on F
  // must select the company, and a press must still open the nearest eligible contact.
  async function encounter() {
    await change('reality');
    const marker = target(map, 'co-f');
    const center = await point(marker);
    const clickPoint = { x: Math.round(center.x), y: Math.round(center.y) };
    assert.equal(frame.engagements.length, state.contacts.length);
    const beforeMove = await sequence();
    await page.mouse.move(clickPoint.x, clickPoint.y);
    const actualMove = await page.evaluate(() => window.qa.pointer.pointermove);
    assert(actualMove && actualMove.seq > beforeMove, 'Expected delivered pointermove on overlap point');
    const moveHits = await evalHitsAt(actualMove);
    assert.equal(moveHits.hover?.kind, 'unit');
    assert.equal(moveHits.hover?.target.id, marker.id);
    assert.equal((await read()).id, marker.id);
    const beforeUp = await sequence();
    await page.mouse.down();
    await page.mouse.up();
    const actualUp = await page.evaluate(() => window.qa.pointer.pointerup);
    assert(actualUp && actualUp.seq > beforeUp, 'Expected delivered pointerup on overlap point');
    const upHits = await evalHitsAt(actualUp);
    assert(upHits.encounter, 'Expected an eligible encounter over F at 1724');
    await page.locator('[role=tooltip][data-engagement-id]').waitFor({ timeout: 5000 });
    const tip = await read();
    assert.equal(tip.contact, upHits.encounter.id,
      'Expected nearest eligible encounter ' + upHits.encounter.id + ' at (' + actualUp.x + ',' + actualUp.y +
      '), got ' + tip.contact + ' (eligible=' + JSON.stringify(upHits.encounters) + ')');
    assert.equal(tip.title, 'Active contact');
    assert(tip.fields.Units);
    checks.push({
      name: 'overlap-click', clickPoint, actualMove, actualUp,
      pane: upHits.pane, expected: upHits.encounter, coincident: upHits.coincident,
      tied: upHits.tied, eligible: upHits.encounters, tip,
    });
    await shot('overlap-click');
    await clear();
    await verifyFrame();
  }

  // D140 first reachable contact center at White Bull Split tick 1415:
  // verify Company G hover if painted on glyph there, and exact nearest eligible
  // encounter ID on deliberate click using actual delivered local coordinates.
  async function whiteBullSplit1415() {
    // Keep hover open across a tick seek without pre-clearing.
    await hover(target(map, 'co-i'), undefined, { keep: true });
    const before = await sequence();
    tick = 1415;
    await slider.fill('1415');
    await snapshot(before, 'seek');
    await tooltip.waitFor({ state: 'detached', timeout: 5000 });
    await settle();
    assert.equal(await tooltip.count(), 0, 'Hover tooltip leaked across 1724->1415 seek');

    await change('split', 'white-bull');
    assert.equal(frame.engagements.length, state.contacts.length);
    const firstReachable = await canvas.evaluate((el, { engagements, contacts }) => {
      const r = el.getBoundingClientRect();
      for (let i = 0; i < engagements.length; i++) {
        const { x, y } = engagements[i];
        if (document.elementFromPoint(r.left + x, r.top + y) === el) {
          return { id: contacts[i], index: i, x, y, clientX: r.left + x, clientY: r.top + y };
        }
      }
      return null;
    }, { engagements: frame.engagements, contacts: state.contacts });
    assert(firstReachable, prefix + 'expected a reachable contact at White Bull Split 1415');

    const beforeMove = await sequence();
    await page.mouse.move(firstReachable.clientX, firstReachable.clientY);
    const actualMove = await page.evaluate(() => window.qa.pointer.pointermove);
    assert(actualMove && actualMove.seq > beforeMove, 'Expected delivered pointermove at White Bull Split 1415');
    const moveHits = await evalHitsAt(actualMove);
    assert(moveHits.hover, prefix + 'expected hover target at White Bull Split 1415 contact center');
    const hoverTip = await read();
    const companyGAtCenter = moveHits.markers.find(m => m.id === 'co-g' && m.onGlyph);
    if (moveHits.hover.kind === 'unit') {
      verifyUnitTooltip(moveHits.hover.target, hoverTip);
      if (companyGAtCenter && moveHits.glyph?.id === 'co-g') {
        assert.equal(hoverTip.id, 'co-g', prefix + 'expected Company G hover at White Bull Split 1415');
      }
    } else {
      assert.equal(hoverTip.contact, moveHits.hover.target.id,
        prefix + 'expected encounter hover ' + moveHits.hover.target.id + ', got ' + hoverTip.contact);
    }

    // Deliberate click at the same point without clearing hover.
    const beforeUp = await sequence();
    await page.mouse.down();
    await page.mouse.up();
    const actualUp = await page.evaluate(() => window.qa.pointer.pointerup);
    assert(actualUp && actualUp.seq > beforeUp, 'Expected delivered pointerup at White Bull Split 1415');
    const upHits = await evalHitsAt(actualUp);
    assert(upHits.encounter, prefix + 'expected an eligible encounter on White Bull Split 1415 click');
    await page.locator('[role=tooltip][data-engagement-id]').waitFor({ timeout: 5000 });
    const clickTip = await read();
    assert.equal(clickTip.contact, upHits.encounter.id,
      prefix + 'White Bull Split 1415 encounter mismatch: expected ' + upHits.encounter.id +
      ' at (' + actualUp.x + ',' + actualUp.y + ') in ' + upHits.pane + ' pane, got ' + clickTip.contact +
      ' (firstReachable=' + firstReachable.id + ', coincident=' +
      JSON.stringify(upHits.coincident.map(e => e.id)) + ', tied=' +
      JSON.stringify(upHits.tied.map(e => ({ id: e.id, i: e.index, d: e.distance }))) + ', eligible=' +
      JSON.stringify(upHits.encounters.map(e => ({ id: e.id, i: e.index, d: e.distance, samePane: e.samePane }))) + ')');
    assert.equal(clickTip.title, 'Active contact');
    assert(clickTip.fields.Units);
    const summary = {
      name: 'white-bull-split-1415',
      firstReachable, actualMove, actualUp,
      pane: upHits.pane,
      companyGPaintedOnGlyph: Boolean(companyGAtCenter),
      hoverKind: moveHits.hover.kind,
      hoverId: moveHits.hover.target.id,
      hoverTip,
      expectedEncounter: upHits.encounter,
      samePaneEncounter: upHits.samePaneEncounter,
      coincident: upHits.coincident,
      tied: upHits.tied,
      eligibleEncounters: upHits.encounters,
      clickTip,
    };
    result.whiteBull1415 = summary;
    checks.push(summary);
    await shot('white-bull-split-1415');
    await clear();
    await verifyFrame();
    await change('reality', 'custer');
  }

  async function enemyContact() {
    await change('belief', 'gall');
    const candidates = map.targets.filter(m => m.enemyBelief && contingents[m.id]);
    assert(candidates.length, "Expected cavalry in Gall's picture at 1724");
    const coverage = result.contactCoverage = {};
    // Explicitly exercise both current and ghost contact states, or record unavailable.
    for (const [kind, ghost] of [['current', false], ['ghost', true]]) {
      await change('belief', 'gall');
      const matching = map.targets.filter(m => m.enemyBelief && contingents[m.id] && m.ghost === ghost);
      if (!matching.length) {
        coverage[kind] = { status: 'unavailable', available: false, count: 0, tick, leader: 'gall', modes: [] };
        checks.push({ name: 'enemy-' + kind + '-unavailable', kind, available: false, tick, leader: 'gall' });
        continue;
      }
      const contact = matching[0];
      await pan(Math.round(frame.width / 2 + 80 - contact.x), Math.round(frame.height / 2 - contact.y));
      for (const next of ['belief', 'split']) {
        await change(next, 'gall');
        const marker = map.targets.find(m => m.id === contact.id && m.inside && m.enemyBelief && m.ghost === ghost);
        assert(marker, 'Expected ' + kind + ' enemy in ' + next);
        const name = 'enemy-' + kind + '-' + next;
        checks.push({ name, ...await hover(marker, name) });
      }
      coverage[kind] = {
        status: 'covered', available: true, count: matching.length,
        id: contact.id, tick, leader: 'gall', modes: ['belief', 'split'],
      };
    }
    await change('reality', 'custer');
    await resetView();
  }

  async function doubleClickFocus(id, originatingView, label) {
    const beforeMarker = map.targets.find(m => m.id === id && m.view === originatingView && m.inside);
    assert(beforeMarker, label + ' expected ' + id + ' inside ' + originatingView + ' before double-click');
    const beforeTerrain = frame.terrain;
    // Keep hover open into the double-click so focus must dismiss it without pre-clearing.
    const initial = await hover(beforeMarker, undefined, { keep: true });
    const before = await sequence();
    await page.mouse.dblclick(initial.center.x, initial.center.y);
    await paint(before);
    const scaleRatio = frame.terrain[2] / beforeTerrain[2];
    assert(scaleRatio > 2, label + ' expected real double-click zoom, got ' + scaleRatio);
    await tooltip.waitFor({ state: 'detached', timeout: 5000 });
    await settle();
    assert.equal(await tooltip.count(), 0, label + ' tooltip leaked after double-click focus');
    const seam = frame.width / 2;
    const focusedMarker = map.targets.find(m => m.id === id && m.view === originatingView && m.inside);
    assert(focusedMarker, label + ' expected ' + id + ' inside originating ' + originatingView + ' pane after focus');
    assert(originatingView === 'reality' ? focusedMarker.x < seam : focusedMarker.x >= seam,
      label + ' focused marker crossed split seam');
    if (leader === 'gall' && originatingView === 'reality' && contingents[id] && tick === 0) {
      assert(!map.targets.some(m => m.view === 'belief' && m.id === id),
        label + ' hidden company must remain absent from Gall Belief');
    }
    const focusedCenter = await point(focusedMarker);
    if (samePoint(focusedCenter, initial.center)) {
      await page.mouse.move(focusedCenter.x - 1, focusedCenter.y);
    }
    const rehover = await hover(focusedMarker, label);
    checks.push({ name: label, id, originatingView, scaleRatio, before: beforeMarker, after: focusedMarker, rehover });
  }

  async function opening() {
    const before = await sequence();
    tick = 0;
    await slider.press('Home');
    await snapshot(before, 'seek');
    // The initial column is clustered. Move it onto the Belief side of
    // the split, clear of both panels, without changing its fan-out.
    const company = map.targets.find(m => m.id === 'co-f');
    await pan(Math.round(frame.width / 2 + 80 - company.x), Math.round(frame.height / 2 - company.y));
    const spot = target(map, 'co-f');
    const rosterCheck = { name: 'opening', hovers: [] };
    checks.push(rosterCheck);
    for (const id of [...Object.keys(contingents).filter(id => id !== 'co-c-det'), 'pack-train']) {
      rosterCheck.hovers.push(await hover(target(map, id), id === 'co-b' ? 'packs' : undefined));
    }
    // Keep tooltip open across leader and mode transitions without pre-clearing.
    await hover(spot, undefined, { keep: true });
    await change('reality', 'gall');
    await tooltip.waitFor({ state: 'detached', timeout: 5000 });
    await settle();
    assert.equal(await tooltip.count(), 0, 'Hover tooltip leaked across leader change');
    await clear();
    await touchTap(target(map, 'co-f'));
    await change('belief', 'gall');
    await tooltip.waitFor({ state: 'detached', timeout: 5000 });
    await settle();
    assert.equal(await tooltip.count(), 0, 'Touch tooltip leaked across mode change');
    checks.push({
      name: 'transition-dismissal', id: 'co-f',
      tickDismissed: true, leaderDismissed: true, modeDismissed: true,
    });

    for (const next of ['belief', 'split']) {
      await change(next, 'gall');
      assert(map.panes.find(p => p.view === 'belief').hidden > 0);
      assert(!map.targets.some(m => m.view === 'belief' && m.id === 'co-f'));
      const center = await point(spot);
      await page.mouse.move(center.x, center.y);
      await settle();
      assert.equal(await tooltip.count(), 0, 'Hidden company exposed in ' + next);
      checks.push({ name: 'hidden-' + next, center, panes: map.panes });
    }

    // Gall Split opening: hidden company within 12px across the split seam must
    // never open from the Belief side, nor from Reality when clipped past the seam.
    await change('split', 'gall');
    const seam = frame.width / 2;
    const seamRaw = map.targets.find(m => m.view === 'reality' && m.id === 'co-f');
    assert(seamRaw, 'Expected co-f in Reality for seam check');
    await pan(Math.round(seam - 4 - seamRaw.x), Math.round(frame.height / 2 - seamRaw.y));
    const seamMarker = map.targets.find(m => m.view === 'reality' && m.id === 'co-f' && m.inside);
    assert(seamMarker, 'Expected co-f inside Reality pane near split seam');
    assert(seam - seamMarker.x > 0 && seam - seamMarker.x <= 6,
      'Expected co-f within 6px left of seam, got ' + (seam - seamMarker.x));
    assert(!map.targets.some(m => m.view === 'belief' && m.id === 'co-f'));
    const seamRealityHover = await hover(seamMarker, undefined, { keep: true });
    const seamProbes = [];
    for (const [label, x] of [['at-seam', seam], ['belief-within-12px', seam + 4]]) {
      const probe = { x, y: Math.round(seamMarker.y) };
      const dist = Math.hypot(probe.x - seamMarker.x, probe.y - seamMarker.y);
      assert(dist > 0 && dist <= 12, label + ' must be within 12px of co-f, got ' + dist);
      assert(!map.targets.some(m => m.view === 'belief' && m.inside &&
        Math.hypot(m.x - probe.x, m.y - probe.y) <= 12), label + ' collides with Belief marker');
      const p = await point(probe);
      await page.mouse.move(p.x, p.y);
      await tooltip.waitFor({ state: 'detached', timeout: 5000 });
      await settle();
      assert.equal(await tooltip.count(), 0, 'Hidden company leaked across seam on hover at ' + label);
      await page.mouse.down();
      await page.mouse.up();
      await settle();
      assert.equal(await tooltip.count(), 0, 'Hidden company leaked across seam on click at ' + label);
      seamProbes.push({ label, probe, distance: dist });
    }
    const usIds = new Set(scenario.units.filter(u => u.sideId === 'us-7th-cavalry').map(u => u.id));
    const leftmostRaw = map.targets
      .filter(m => m.view === 'reality' && usIds.has(m.id))
      .sort((a, b) => a.x - b.x)[0];
    assert(leftmostRaw, 'Expected US unit in Reality for clipped seam check');
    await pan(Math.round(seam + 4 - leftmostRaw.x), 0);
    const clipped = map.targets.find(m => m.view === 'reality' && m.id === leftmostRaw.id);
    assert(clipped && !clipped.inside && clipped.x >= seam && clipped.x - seam <= 6,
      'Expected clipped US unit within 6px right of seam');
    assert(!map.targets.some(m => m.view === 'belief' && m.id === clipped.id));
    const realityProbe = { x: seam - 4, y: Math.round(clipped.y) };
    const clippedDist = Math.hypot(realityProbe.x - clipped.x, realityProbe.y - clipped.y);
    assert(clippedDist > 0 && clippedDist <= 12, 'Clipped seam probe must be within 12px, got ' + clippedDist);
    assert(!map.targets.some(m => m.inside &&
      Math.hypot(m.x - realityProbe.x, m.y - realityProbe.y) <= 12), 'Clipped seam probe collides with visible marker');
    const rp = await point(realityProbe);
    await page.mouse.move(rp.x, rp.y);
    await settle();
    assert.equal(await tooltip.count(), 0, 'Clipped hidden company leaked across seam on Reality hover');
    await page.mouse.down();
    await page.mouse.up();
    await settle();
    assert.equal(await tooltip.count(), 0, 'Clipped hidden company leaked across seam on Reality click');
    checks.push({
      name: 'seam-hidden-split', id: seamMarker.id, seam,
      realityMarker: seamMarker, realityHover: seamRealityHover.tip.id,
      probes: seamProbes, clipped: { id: clipped.id, x: clipped.x, y: clipped.y, probe: realityProbe, distance: clippedDist },
    });
    await shot('seam-hidden-split');

    // Real double-click focus and rehover within the originating pane (Reality and Belief).
    const focusRealityRaw = map.targets.find(m => m.view === 'reality' && m.id === 'co-f');
    assert(focusRealityRaw, 'Expected co-f in Reality for double-click focus');
    await pan(Math.round(seam - 90 - focusRealityRaw.x), Math.round(frame.height / 2 + 80 - focusRealityRaw.y));
    await doubleClickFocus('co-f', 'reality', 'dblclick-focus-reality');
    await resetView();

    await change('split', 'custer');
    const focusBeliefRaw = map.targets.find(m => m.view === 'belief' && m.id === 'co-f');
    assert(focusBeliefRaw, 'Expected co-f in Belief for double-click focus');
    await pan(Math.round(seam + 90 - focusBeliefRaw.x), Math.round(frame.height / 2 + 80 - focusBeliefRaw.y));
    await doubleClickFocus('co-f', 'belief', 'dblclick-focus-belief');
    await resetView();

    // Touch Reality company around x700 at 1600px, resize 1600->1280 without moving pointer, assert dismissal.
    if (width === 1600) {
      await change('split', 'gall');
      const touchRaw = map.targets.find(m => m.view === 'reality' && m.id === 'co-f');
      assert(touchRaw, 'Expected co-f in Reality for touch resize check');
      await pan(Math.round(700 - touchRaw.x), Math.round(360 - touchRaw.y));
      const touchedMarker = map.targets.find(m => m.view === 'reality' && m.id === 'co-f' && m.inside);
      assert(touchedMarker && Math.abs(touchedMarker.x - 700) <= 2 && touchedMarker.x < frame.width / 2,
        'Expected co-f in Reality around x700 at 1600px, got ' + touchedMarker?.x);
      assert(!map.targets.some(m => m.view === 'belief' && m.id === 'co-f'));
      await clear();
      const touched = await touchTap(touchedMarker, 'touch-x700-before-resize');
      assert.equal(await tooltip.count(), 1, 'Expected touch tooltip to remain open after lift');
      const beforeResize = await sequence();
      await page.setViewportSize({ width: 1280, height: 800 });
      await paint(beforeResize, 1280);
      assert.equal(frame.width, 1280);
      assert(touchedMarker.x >= frame.width / 2, 'Touched x~700 should now lie past the 1280 split seam');
      await tooltip.waitFor({ state: 'detached', timeout: 5000 });
      await settle();
      assert.equal(await tooltip.count(), 0, 'Touch tooltip leaked across 1600->1280 resize');
      await shot('touch-x700-after-resize');
      checks.push({
        name: 'touch-resize-dismissal', id: touchedMarker.id,
        before: { width: 1600, x: touchedMarker.x, y: touchedMarker.y, tip: touched.tip.id },
        after: { width: 1280, seam: frame.width / 2 },
      });
      const beforeRestore = await sequence();
      await page.setViewportSize({ width, height });
      await paint(beforeRestore, width);
      await resetView();
    }

    await change('split', 'custer');
    const variantRaw = map.targets.find(m => m.view === 'belief' && m.id === 'co-f');
    assert(variantRaw, 'Expected co-f in Belief before variant check');
    await pan(Math.round(frame.width / 2 + 80 - variantRaw.x), Math.round(frame.height / 2 - variantRaw.y));
    const index = scenario.variants.indexOf(variant);
    assert(index >= 0);
    const start = await sequence();
    await page.locator('.variant-option input').nth(index).check();
    await snapshot(start, 'init', [variant]);
    for (const id of ['co-c', 'co-c-det', 'co-b']) {
      const marker = target(map, id);
      assert.equal(marker.view, 'belief');
      const name = 'variant-' + id;
      checks.push({ name, ...await hover(marker, name) });
    }
    await verifyFrame();
  }

  const url = new URL('http://127.0.0.1:' + server.address().port + '/?tick=1722&leader=custer&mode=reality');
  if (focused) url.search += '&focusX=4228&focusY=16572&zoom=5';
  const response = await page.goto(url.href);
  assert.equal(response.status(), 200);
  await snapshot(0, 'init');
  await page.locator('.left-rail').waitFor();
  assert.equal(await page.locator('.losses-heading').getAttribute('aria-expanded'), 'false');
  for (const nextTick of [1722, 1723, 1724]) {
    if (nextTick !== tick) {
      const before = await sequence();
      tick = nextTick;
      await slider.press('ArrowRight');
      await snapshot(before, 'seek');
    }
    assert(state.leaders.find(l => l.id === 'custer').alive);
    await matrix(focused ? 'focus' : 'default');
    if (!focused) {
      await pan(110, 45);
      await resetView();
      await matrix('reset');
    }
  }
  if (focused) {
    await encounter();
    const marker = target(map, 'co-i');
    await pan(0, Math.round(frame.height - 35 - marker.y));
    const edge = target(map, 'co-i');
    assert(frame.height - edge.y < 36);
    checks.push({ name: 'lower-edge', ...await hover(edge, 'lower-edge') });
  } else {
    await enemyContact();
    await whiteBullSplit1415();
    await opening();
  }
  await verifyFrame();
  assert.equal(await page.locator('.rail-metrics .error').count(), 0);
  const matrixChecks = checks.filter(c => c.centers);
  const centers = matrixChecks.flatMap(c => c.centers).length;
  const hovers = matrixChecks.flatMap(c => c.hovers).length;
  assert.equal(centers, focused ? 27 : 54);
  assert.equal(hovers, focused ? 27 : 18);
  console.log('PASS', width, focused ? 'focused' : 'default/reset', matrixChecks.length, 'frames,', centers, 'visible centers,', hovers,
    'matrix hovers,', checks.length - matrixChecks.length, 'additional groups');
  if (result.whiteBull1415) {
    const wb = result.whiteBull1415;
    console.log('WHITE-BULL-1415', width, 'pane=' + wb.pane, 'first=' + wb.firstReachable.id,
      'coGOnGlyph=' + wb.companyGPaintedOnGlyph, 'hover=' + wb.hoverKind + ':' + wb.hoverId,
      'click=' + wb.clickTip.contact, 'expected=' + wb.expectedEncounter.id,
      'coincident=' + wb.coincident.length, 'tied=' + wb.tied.length);
  }
  if (result.contactCoverage) {
    const summary = Object.entries(result.contactCoverage)
      .map(([kind, info]) => kind + '=' + info.status +
        (info.id ? '(' + info.id + ':' + info.modes.join('+') + ')' : '(0 candidates at tick ' + info.tick + ')'))
      .join(' ');
    console.log('CONTACT-COVERAGE', width, summary);
  }
}

let browser;
try {
  await access(join(out, 'index.html'));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  browser = await chromium.launch();
  for (const [width, height] of [[1280, 800], [1600, 1000]]) {
    const baseline = new Map();
    for (const focused of [false, true]) {
      const result = { width, height, focused, moves: [], checks: [], errors: [] };
      results.push(result);
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: true });
      try {
        await exercise(page, result, baseline);
        result.passed = true;
      } catch (error) {
        process.exitCode = 1;
        result.passed = false;
        result.failure = error.stack;
        console.error('FAIL', width, height, { focused }, error);
        result.trace = await page.evaluate(() => {
          const { requests, replies, errors, frame } = window.qa;
          return { requests, replies, errors, frame };
        }).catch(() => null);
        await page.screenshot({ path: join(temp, width + '-' + focused + '-failure.png') }).catch(() => {});
      } finally {
        await page.close();
      }
    }
  }
} finally {
  await browser?.close();
  server.close();
  await writeFile(join(temp, 'results.json'), JSON.stringify(results, null, 2) + '\n');
}
