// Run with node scripts/d141-visual.mjs after rebuilding out/.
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
const out = join(repo, 'out');
const { chromium } = createRequire(import.meta.url)('../.claude/visual-qa/node_modules/playwright');
const temp = await mkdtemp(join(tmpdir(), 'd141-'));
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
  const qa = window.qa = { seq: 0, requests: [], replies: [], errors: [] };
  window.Worker = class extends Worker {
    postMessage(message, ...args) {
      qa.requests.push({ ...message, seq: ++qa.seq });
      super.postMessage(message, ...args);
    }
    constructor(...args) {
      super(...args);
      this.addEventListener('message', event => {
        const { type, runId, requestId, leaderId, tick, state, scenario, message } = event.data;
        if (type === 'error') qa.errors.push(message);
        const record = () => {
          const reply = { type, runId, requestId, leaderId, tick: state?.tick ?? tick, seq: ++qa.seq };
          qa.replies.push(reply);
          if (scenario) {
            const { sides, units, leaders, variants } = scenario;
            qa.scenario = { sides, units, leaders, variants: variants.map(v => v.id) };
          }
          if (state) {
            const { units, leaders, believedPictures } = state;
            qa.snapshot = { reply, units, leaders, believedPictures };
          }
        };
        if (type === 'ready' && qa.hold) {
          event.stopImmediatePropagation();
          qa.release = () => {
            qa.hold = false;
            delete qa.release;
            record();
            this.onmessage(event);
          };
        } else record();
      });
    }
  };

  const proto = CanvasRenderingContext2D.prototype;
  const { setTransform, drawImage } = proto;
  proto.drawImage = function (...args) {
    const result = drawImage.apply(this, args);
    if (this.canvas.matches('.viewshed-overlay')) {
      qa.overlay = { ...this.canvas.dataset, seq: ++qa.seq, leader: document.querySelector('#leader').value };
    } else if (this.canvas.matches('.battle-map')) qa.frame.terrain = true;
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
      markers: [], rings: [], clips: [], tethers: [], engagements: [],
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
      if (circle && (circle.r === 13.5 || color === '#ffda69' || color === '#382e1d')) {
        frame.rings.push({ pane, ...circle, alpha, color, width: this.lineWidth, dash: this.getLineDash() });
      }
      if (line?.to && Math.abs(this.lineWidth - 0.7) < 0.001) frame.tethers.push({ pane, ...line });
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

function checkMap(frame, scenario, state) {
  const { width, height, leader, mode, markers, rings } = frame;
  const half = width / 2;
  const observer = scenario.leaders.find(l => l.id === leader);
  const attached = state.units.find(u => u.id === observer?.attachedToUnitId);
  const alive = state.leaders.find(l => l.id === leader)?.alive;
  const split = mode === 'split';
  assert.deepEqual(frame.clips, split ? [
    { x: 0, y: 0, w: half, h: height }, { x: half, y: 0, w: half, h: height },
  ] : []);
  const evidence = [];
  for (const view of split ? ['reality', 'belief'] : [mode]) {
    const pane = split ? view : 'full';
    const picture = view === 'belief' && state.believedPictures[observer.sideId];
    const own = u => scenario.units[u.unitIndex].sideId === observer?.sideId;
    // fanOutMarkerProjections emits markers in id order in each clip, even
    // when the corresponding center lies outside that clip.
    const visible = state.units.filter(u => !picture || own(u) || picture[u.id])
      .sort((a, b) => a.id.localeCompare(b.id));
    const drawn = markers.filter(m => m.pane === pane);
    assert.equal(drawn.length, visible.length, view + ' marker count');
    for (const [i, unit] of visible.entries()) {
      const side = scenario.units[unit.unitIndex].sideId;
      const shape = unit.endState === 'DESTROYED' ? 'terminal' : side === 'us-7th-cavalry' ? 'square' : 'diamond';
      assert.equal(drawn[i].shape, shape, unit.id);
      assert.equal(drawn[i].color, scenario.sides.find(s => s.id === side).color, unit.id);
      assert.equal(drawn[i].ghost, Boolean(picture && !own(unit) && picture[unit.id].status === 'lastKnown'), unit.id);
    }
    const target = drawn[visible.indexOf(attached)];
    const eligible = alive && target && !target.ghost && target.shape !== 'terminal' && !attached.withdrawnOffField;
    const strokes = rings.filter(r => r.pane === pane);
    assert.equal(strokes.length, eligible ? 2 : 0, view + ' halo strokes for ' + leader);
    for (const [i, stroke] of strokes.entries()) {
      assert(samePoint(stroke, target), 'Halo missed ' + attached.id + ' in ' + view);
      assert.deepEqual(stroke, {
        pane, x: stroke.x, y: stroke.y, r: 13.5, start: 0, end: 2 * Math.PI,
        alpha: 1, color: i ? '#ffda69' : '#382e1d', width: i ? 1.75 : 3.5, dash: [],
      });
    }
    const tether = target && frame.tethers.find(t => t.pane === pane && samePoint(t.to, target) && !samePoint(t, target));
    const inClip = target && target.y >= 0 && target.y < height && target.x >= 0 && target.x < width &&
      (!split || (view === 'reality' ? target.x < half : target.x >= half));
    evidence.push({ view, total: drawn.length, hidden: state.units.length - drawn.length,
      ghosts: drawn.filter(m => m.ghost).length, unit: attached?.id, alive, target, tether, inClip, strokes });
  }
  assert.equal(evidence.reduce((n, p) => n + p.strokes.length, 0), rings.length,
    'Unexpected halo outside the active pane(s)');
  return evidence;
}

function expectedLosses(scenario, state) {
  const rows = state.units.map(u => {
    const { id, sideId, name } = scenario.units[u.unitIndex];
    assert.equal(id, u.id);
    return { id, sideId, name, losses: u.casualties, killed: u.killed, wounded: u.wounded };
  });
  const sides = scenario.sides.map(({ id, name }) => {
    const units = rows.filter(u => u.sideId === id);
    const sum = key => String(units.reduce((total, u) => total + u[key], 0));
    return [id, name, sum('losses'), sum('killed'), sum('wounded')];
  });
  return {
    total: String(rows.reduce((total, u) => total + u.losses, 0)),
    sides,
    units: rows.filter(u => u.losses > 0)
      .sort((a, b) => a.sideId.localeCompare(b.sideId) || b.losses - a.losses || a.name.localeCompare(b.name))
      .map(u => [u.id, u.name, String(u.losses), String(u.killed), String(u.wounded)]),
  };
}

// Test actual hit targets, including every cell in the scrollable loss table.
function inspectPanel(body) {
  const panel = body.closest('.losses-panel');
  const failures = [];
  const audit = el => {
    const r = el.getBoundingClientRect();
    const b = body.getBoundingClientRect();
    if (!r.width || !r.height || r.left < b.left - 1 || r.right > b.right + 1 ||
        r.top < b.top - 1 || r.bottom > b.bottom + 1 || el.scrollWidth > el.clientWidth + 1 ||
        el.scrollHeight > el.clientHeight + 1 ||
        !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) {
      failures.push({ text: el.textContent, rect: r.toJSON() });
    }
  };
  body.scrollTop = 0;
  const all = s => [...body.querySelectorAll(s)];
  const text = el => el.textContent.trim();
  const sides = all('.loss-side-totals p').map(p => {
    audit(p);
    const get = s => text(p.querySelector(s));
    return [p.dataset.sideId, get('span:first-child'), get('b'), get('.loss-killed'), get('.loss-wounded')];
  });
  const headers = all('thead th');
  headers.forEach(audit);
  const units = all('tbody tr').map(row => {
    row.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    const cells = [...row.cells];
    cells.forEach(audit);
    return [row.dataset.unitId, ...cells.map(text)];
  });
  const scrolled = body.scrollTop;
  body.scrollTop = body.scrollHeight;
  headers.forEach(audit);
  const atBottom = {
    scrollTop: body.scrollTop, bodyTop: body.getBoundingClientRect().top + body.clientTop,
    headers: headers.map(el => el.getBoundingClientRect().toJSON()),
  };
  body.scrollTop = 0;
  return {
    values: { total: text(panel.querySelector('.losses-heading b')), sides, units },
    headers: headers.map(text), failures, scrolled, atBottom,
    placeholders: all('.reserved, [aria-disabled=true], .losses-pending').length,
    overflowX: body.scrollWidth - body.clientWidth,
    panel: panel.getBoundingClientRect().toJSON(),
    timelineTop: document.querySelector('.timeline').getBoundingClientRect().top,
  };
}

function inspectControls(scroll) {
  const panel = document.querySelector('.parameters-panel');
  const bounds = panel.getBoundingClientRect();
  const losses = document.querySelector('.losses-panel').getBoundingClientRect();
  panel.scrollTop = 0;
  const targets = document.querySelectorAll([
    '#simulation-seed', '.variant-option input', '.reset-baseline', '.accuracy-open', '.roster-note',
    '.map-tools > button', '.losses-heading', '#leader', '.segmented button', '.viewshed-toggle',
    '.index-heading', '.timeline button', '.timeline input',
  ].join(','));
  const hits = [...targets].map(el => {
    if (scroll && panel.contains(el)) el.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return { name: el.id || el.getAttribute('aria-label') || el.labels?.[0]?.innerText || el.innerText,
      reachable: el.contains(hit), scrollTop: panel.scrollTop, rect: r.toJSON() };
  });
  return { hits, scrollTop: panel.scrollTop, clientHeight: panel.clientHeight, scrollHeight: panel.scrollHeight,
    gap: losses.top - bounds.bottom };
}

function sampleLossHeaders(body, scrollTop) {
  body.scrollTop = scrollTop;
  const innerTop = body.getBoundingClientRect().top + body.clientTop;
  const headers = [...body.querySelectorAll('thead th')].map(th => {
    const rect = th.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    return {
      offset: rect.top - innerTop, left: rect.left, right: rect.right,
      topEdgeHit: th.contains(document.elementFromPoint(x, rect.top + 1)),
    };
  });
  return {
    innerTop, scrollTop: body.scrollTop, maxScroll: body.scrollHeight - body.clientHeight, headers,
    totalsOffset: body.querySelector('.loss-side-totals p').getBoundingClientRect().top - innerTop,
    totalsBottom: body.querySelector('.loss-side-totals').getBoundingClientRect().bottom - innerTop,
  };
}

async function exercise(page, result) {
  const { width, errors, checks } = result;
  page.setDefaultTimeout(120000);
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(observe);
  const loc = s => page.locator(s);
  const heading = loc('.losses-heading');
  const slider = loc('[aria-label="Simulation time"]');
  const sequence = () => page.evaluate(() => window.qa.seq);
  const shot = async name => {
    const file = width + '-' + name + '.png';
    const png = await page.screenshot({ path: join(temp, file) });
    result.images.push(file);
    return png;
  };

  // A valid clip can still sit behind the losses panel. Verify the actual
  // composited image after closing it, on each side of the split.
  async function visibleSplit(check, view) {
    const pane = check.panes.find(p => p.view === view);
    assert(pane?.inClip && pane.strokes.length === 2);
    const { x, y } = pane.target;
    const center = await loc('.battle-map').evaluate((canvas, { x, y }) => {
      const r = canvas.getBoundingClientRect();
      return { x: x + r.left, y: y + r.top, clear: document.elementFromPoint(x + r.left, y + r.top) === canvas };
    }, { x, y });
    assert(center.clear, 'Covered marker in ' + view);
    const png = PNG.sync.read(await shot('visible-' + view));
    let gold = 0;
    for (let j = Math.floor(center.y) - 15; j <= center.y + 15; j++) {
      for (let i = Math.floor(center.x) - 15; i <= center.x + 15; i++) {
        if (Math.abs(Math.hypot(i + 0.5 - center.x, j + 0.5 - center.y) - 13.5) > 1) continue;
        if (png.data.readUInt32BE(4 * (j * png.width + i)) === 0xffda69ff) gold++;
      }
    }
    pane.visible = { center, gold };
    assert(gold > 0, 'No visible gold halo at the marker in ' + view);
  }

  let runId = 0, tick = 1520, leader = '', mode = 'reality', viewshed = false;
  let scenario, state;
  async function paint(name, after, overlayAfter = null) {
    await page.waitForFunction(({ after, leader, mode, time, overlayAfter, tick, runId }) => {
      const { frame, overlay, requests, replies, errors } = window.qa;
      if (errors.length) return true;
      if (!frame?.terrain || !frame.contours || !frame.markers.length || frame.seq <= after ||
          frame.leader !== leader || frame.mode !== mode || frame.clock !== time) return false;
      if (overlayAfter === null) return true;
      const request = requests.findLast(r => r.type === 'viewshed' && r.seq > overlayAfter);
      const reply = replies.findLast(r => r.type === 'viewshed' && r.seq > request?.seq);
      return request?.runId === runId && request.leaderId === leader &&
        reply?.runId === runId && reply.leaderId === leader && reply.tick === tick &&
        overlay?.seq > reply.seq && overlay.leader === leader && overlay.currentTick === String(tick) &&
        overlay.mix === '1';
    }, { after, leader, mode, time: clock(tick), overlayAfter, tick, runId });
    const { frame, overlay, errors } = await page.evaluate(() => {
      const { frame, overlay, errors } = window.qa;
      return { frame, overlay, errors };
    });
    assert.deepEqual(errors, []);
    assert.equal(await loc('#leader').inputValue(), leader);
    assert.equal(await loc('.segmented [aria-pressed=true]').textContent(), mode);
    assert.equal(await loc('.viewshed-toggle').getAttribute('aria-checked'), String(viewshed));
    assert.equal(await loc('.viewshed-overlay').count(), Number(viewshed));
    const check = { name, runId, tick, leader, mode, after, draw: frame.seq, overlay: viewshed ? overlay : undefined };
    checks.push(check);
    check.panes = checkMap(frame, scenario, state);
    return check;
  }

  async function snapshot(name, requestType, before, variantIds = []) {
    const init = requestType === 'init';
    if (init) runId++;
    await page.waitForFunction(({ before, runId, requestType, tick }) => {
      const { requests, snapshot, errors } = window.qa;
      if (errors.length) return true;
      const request = requests.findLast(r => r.type === requestType);
      const reply = snapshot?.reply;
      return request?.seq > before && request.runId === runId && request.tick === tick &&
        reply?.seq > request.seq && reply.runId === runId && reply.tick === tick &&
        (requestType === 'init' ? reply.type === 'ready' :
          reply.type === 'state' && Number.isInteger(request.requestId) && request.requestId > 0 &&
          reply.requestId === request.requestId);
    }, { before, runId, requestType, tick });
    const payload = await page.evaluate(type => {
      const { requests, snapshot, scenario, errors } = window.qa;
      return { request: requests.findLast(r => r.type === type), snapshot, scenario, errors };
    }, requestType);
    assert.deepEqual(payload.errors, []);
    state = payload.snapshot;
    scenario = payload.scenario;
    if (init) {
      assert.equal(payload.request.seed, 18760600);
      assert.deepEqual(payload.request.variantIds, variantIds);
      assert.equal(scenario.units.some(u => u.id === 'co-c-det'), variantIds.includes('v-c-company-split'));
      assert.equal(await loc('#simulation-seed').inputValue(), '18760600');
      assert.deepEqual(await loc('.variant-option input').evaluateAll((inputs, ids) =>
        inputs.flatMap((el, i) => el.checked ? [ids[i]] : []), scenario.variants), variantIds);
    }
    const check = await paint(name, state.reply.seq, viewshed ? state.reply.seq : null);
    check.request = payload.request;
    check.reply = state.reply;
    assert.equal(await slider.inputValue(), String(tick));
    assert.equal(await slider.getAttribute('aria-valuetext'), clock(tick));
    assert.equal(await loc('.play').textContent(), 'PLAY');
    assert.equal(await loc('.destroyed-roster').getAttribute('data-destroyed-ids'),
      state.units.filter(u => u.endState === 'DESTROYED').map(u => u.id).join(','));
    const expected = expectedLosses(scenario, state);
    assert.equal(await heading.locator('b').textContent(), expected.total);
    if (await heading.getAttribute('aria-expanded') === 'false') await heading.click();
    const body = loc('.losses-body');
    check.losses = await body.evaluate(inspectPanel);
    const { values, headers, failures, overflowX, placeholders, panel, timelineTop } = check.losses;
    assert.deepEqual(values, expected);
    assert.deepEqual(headers, ['Unit', 'Losses', 'Killed', 'Wounded']);
    assert.equal(placeholders, 0);
    assert.deepEqual(failures, []);
    for (const rect of check.losses.atBottom.headers) assert(rect.top >= check.losses.atBottom.bodyTop);
    assert.equal(overflowX, 0);
    assert(panel.x >= 0 && panel.right <= width && panel.top >= 0 && panel.bottom <= timelineTop);
    await shot(name);
    const initial = await body.evaluate(sampleLossHeaders, 0);
    const normalOffset = initial.headers[0].offset;
    assert.equal(initial.totalsOffset, 8, 'Initial spacing above totals');
    assert(normalOffset > initial.totalsBottom, 'Headers start below the totals');
    const max = initial.maxScroll;
    // Sample inside the sticky range when reachable, otherwise inside the available scroll range.
    const start = max > normalOffset ? normalOffset : 0;
    const middle = Math.floor((start + max) / 2);
    if (name === 'company-split') {
      assert(middle > normalOffset && middle < max, 'Split table must pin before maximum scroll');
    }
    check.losses.headerPositions = {};
    for (const [position, target] of [['initial', 0], ['intermediate', middle], ['maximum', max]]) {
      const sample = position === 'initial' ? initial : await body.evaluate(sampleLossHeaders, target);
      check.losses.headerPositions[position] = sample;
      assert.equal(sample.scrollTop, target);
      const expectedOffset = Math.max(0, normalOffset - target);
      for (const header of sample.headers) {
        assert(Math.abs(header.offset - expectedOffset) <= 0.5, name + ' ' + position + ' header offset');
        assert(header.topEdgeHit, name + ' ' + position + ' header top edge is covered');
      }
      if (name === 'company-split' && position !== 'initial') {
        const png = PNG.sync.read(await shot(name + '-' + position));
        // The border and padding above the labels must mask moving row text on every scanline.
        const top = Math.round(sample.innerTop);
        const left = Math.ceil(sample.headers[0].left);
        const right = Math.floor(sample.headers.at(-1).right);
        for (let y = top; y < top + 3; y++) {
          const color = png.data.readUInt32BE(4 * (y * png.width + left));
          for (let x = left + 1; x < right; x++) {
            assert.equal(png.data.readUInt32BE(4 * (y * png.width + x)), color,
              position + ' pinned header shows content at (' + x + ', ' + y + ')');
          }
        }
      }
    }
    await body.evaluate(el => { el.scrollTop = 0; });
    return check;
  }

  async function selectLeader(id) {
    const before = await sequence();
    leader = id;
    if (!leader) mode = 'reality';
    await loc('#leader').selectOption(id);
    return paint(id || 'no-observer', before, viewshed ? before : null);
  }
  async function selectMode(next) {
    const before = await sequence();
    mode = next;
    await loc('.segmented button').filter({ hasText: next }).click();
    return paint(next, before);
  }
  async function controls(name) {
    const open = await page.evaluate(inspectControls, true);
    checks.push({ name: name + '-open', runId, tick, layout: open });
    assert.equal(open.hits.length, 24);
    assert.deepEqual(open.hits.filter(h => !h.reachable), []);
    assert(open.gap >= 0 && open.scrollTop > 0);
    await loc('.losses-body').evaluate(el => { el.scrollTop = el.scrollHeight; });
    await shot(name + '-open');
    await heading.click();
    await loc('.losses-body').waitFor({ state: 'detached' });
    const layout = await page.evaluate(inspectControls);
    checks.push({ name, runId, tick, layout });
    assert.equal(layout.hits.length, 24);
    assert.deepEqual(layout.hits.filter(h => !h.reachable), []);
    assert.equal(layout.scrollTop, 0);
    await shot(name);
    await heading.press('Enter');
    await page.keyboard.press('Tab');
    assert(await loc('.losses-body').evaluate(el => el === document.activeElement && el.matches(':focus-visible')));
  }
  async function rerun(name, variant) {
    const before = await page.evaluate(() => {
      window.qa.hold = true;
      return window.qa.seq;
    });
    if (variant) {
      const index = scenario.variants.indexOf(variant);
      assert(index >= 0);
      await loc('.variant-option input').nth(index).check();
    } else await loc('.reset-baseline').click();
    await page.waitForFunction(before => {
      const { release, frame, errors } = window.qa;
      return errors.length || (release && frame.seq > before && !frame.markers.length);
    }, before);
    assert.deepEqual(await page.evaluate(() => window.qa.errors), []);
    assert.equal(await heading.locator('b').textContent(), '…');
    assert.equal(await loc('.losses-body').count(), 1);
    assert.equal(await loc('.loss-side-totals p, .losses-body tbody tr, .viewshed-overlay').count(), 0);
    assert(await slider.isDisabled());
    assert.deepEqual(await page.evaluate(() => window.qa.frame.rings), []);
    await shot(name + '-pending');
    await page.evaluate(() => window.qa.release());
    return snapshot(name, 'init', before, variant ? [variant] : []);
  }

  await page.goto('http://127.0.0.1:' + server.address().port);
  await snapshot('initial', 'init', 0);
  const beforeHome = await sequence();
  tick = 0;
  await slider.press('Home');
  const start = await snapshot('opening', 'seek', beforeHome);
  assert.equal(start.losses.values.total, '0');
  const custer = (await selectLeader('custer')).panes[0];
  assert(custer.tether && custer.strokes.length && custer.inClip, 'Expected a fanned observer at opening');
  const reno = (await selectLeader('reno')).panes[0];
  assert(!samePoint(reno.target, custer.target));
  // Earlier markers win ties within the 12px hit radius, so the center
  // itself may resolve to a neighbor. Pick an exposed part of Reno's hit area.
  const position = await loc('.battle-map').evaluate((canvas, target) => {
    const { markers, engagements } = window.qa.frame;
    const { left, top } = canvas.getBoundingClientRect();
    for (let radius = 0; radius <= 11; radius++) {
      for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 12) {
        const x = Math.round(target.x + Math.cos(angle) * radius);
        const y = Math.round(target.y + Math.sin(angle) * radius);
        const distance = point => Math.hypot(point.x - x, point.y - y);
        const hit = markers.find(point => distance(point) <= 12);
        if (hit?.x === target.x && hit.y === target.y && engagements.every(point => distance(point) > 11) &&
            document.elementFromPoint(x + left, y + top) === canvas) return { x, y };
      }
    }
  }, reno.target);
  assert(position, 'Expected a reachable point on Reno’s marker');
  await loc('.battle-map').hover({ position });
  await loc('.unit-tooltip[data-unit-id="co-a"]').waitFor({ timeout: 5000 });
  await shot('cluster');
  await selectMode('belief');
  const gall = await selectLeader('gall');
  assert(gall.panes[0].hidden > 0 && gall.panes[0].strokes.length, 'Expected filtered coalition view');
  await shot('belief');
  await selectLeader('custer');
  const beforeToggle = await sequence();
  viewshed = true;
  await loc('.viewshed-toggle').click();
  // Viewshed toggles only redraw the overlay. Require its matching raster
  // paint, then exercise a leader change that must repaint both canvases.
  await paint('viewshed', state.reply.seq, beforeToggle);
  await selectLeader('reno');
  const split = await selectMode('split');
  assert(split.panes[0].inClip && split.panes[0].strokes.length);
  assert(split.panes[1].hidden > 0);
  await shot('split-viewshed');
  const scouts = await selectLeader('bloody-knife');
  assert(scouts.panes[1].inClip && scouts.panes[1].strokes.length);
  const beforeStep = await sequence();
  tick = 1;
  await slider.press('ArrowRight');
  const stepped = await snapshot('split-step', 'seek', beforeStep);
  await loc('.viewshed-toggle').click();
  viewshed = false;
  await loc('.viewshed-overlay').waitFor({ state: 'detached' });
  await heading.click();
  await loc('.losses-body').waitFor({ state: 'detached' });
  // At compact width the parameters panel expands over the scouts when
  // losses close. Pan using the map's pointer controls, then reset the view.
  const right = stepped.panes[1];
  right.coveredByParameters = await loc('.battle-map').evaluate((canvas, point) => {
    const r = canvas.getBoundingClientRect();
    return !!document.elementFromPoint(point.x + r.left, point.y + r.top)?.closest('.parameters-panel');
  }, right.target);
  if (right.coveredByParameters) {
    await shot('parameters-over-scouts');
    const beforePan = await sequence();
    await page.mouse.move(width / 2 + 100, 400);
    await page.mouse.down();
    await page.mouse.move(width / 2 - 200, 400);
    await page.mouse.up();
    const shifted = await paint('pan-scouts', beforePan);
    assert(samePoint(shifted.panes[1].target, { x: right.target.x - 300, y: right.target.y }));
    await visibleSplit(shifted, 'belief');
    const beforeReset = await sequence();
    await loc('.map-tools button').filter({ hasText: 'Reset view' }).click();
    const reset = await paint('reset-map', beforeReset);
    assert(samePoint(reset.panes[1].target, right.target));
  } else await visibleSplit(stepped, 'belief');
  await visibleSplit(await selectLeader('reno'), 'reality');
  await heading.click();
  await loc('.losses-body').waitFor();
  await selectLeader('custer');
  await selectMode('reality');
  await loc('.map-tools button').filter({ hasText: 'Legend' }).click();
  await loc('.map-legend dt').filter({ hasText: 'POV halo' }).waitFor();
  await shot('legend');
  await loc('.map-tools button').filter({ hasText: 'Legend' }).click();

  const beforeEnd = await sequence();
  tick = 2160;
  await slider.press('End');
  const end = await snapshot('end', 'seek', beforeEnd);
  assert.equal(end.panes[0].target.shape, 'terminal');
  assert.equal(end.panes[0].strokes.length, 0);
  for (const column of [3, 4]) assert(end.losses.values.units.some(row => Number(row[column]) > 0));
  await controls('baseline-controls');
  await selectLeader('reno');
  await selectLeader('');
  await selectLeader('reno');
  await rerun('company-split', 'v-c-company-split');
  const restored = await rerun('reset', undefined);
  assert.deepEqual(restored.losses.values, end.losses.values);
  await rerun('last-stand', 'v-organized-last-stand');
  await controls('last-stand-controls');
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
    const result = { width, height, checks: [], errors: [], images: [] };
    results.push(result);
    const page = await browser.newPage({ viewport: { width, height } });
    try {
      await exercise(page, result);
      result.passed = true;
      console.log('PASS', width, height, result.checks.length, 'check groups');
    } catch (error) {
      process.exitCode = 1;
      result.passed = false;
      result.failure = error.stack;
      console.error('FAIL', width, height, error);
      await page.screenshot({ path: join(temp, width + '-failure.png') }).catch(() => {});
    } finally {
      result.trace = await page.evaluate(() => {
        const { requests, replies, errors, frame, overlay } = window.qa;
        return { requests, replies, errors, frame, overlay };
      }).catch(() => null);
      await page.close();
    }
  }
} finally {
  await browser?.close();
  server.close();
  await writeFile(join(temp, 'results.json'), JSON.stringify(results, null, 2) + '\n');
}
