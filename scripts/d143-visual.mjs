// Run with node scripts/d143-visual.mjs [out] after rebuilding out/.
// Chromium needs a writable scratch TEMP. Point TEMP and TMP at a writable
// scratch folder so evidence lands in <TEMP>/d143-*.
//
// WO-D143 browser contract (seed 18760600, 1280x800 and 1600x1000):
//   WB1-WB7 White Bull Split 1415 pane-scoped encounters, G2-G3 Belief ghosts,
//   L1-L5 label layout and DOM title, C1-C6 parameters collapse, D141 scouts
//   reachability with parameters collapsed, Company L destruction captures for
//   visual review, and narrow-viewport (390x844, 320x568, 640x400) measurements.
// Browser outcomes are discovered from this run's own worker payloads; nothing
// here assumes a headless result. Each check reports PASS, FAIL, UNAVAILABLE
// (with evidence) or NOT-RUN; any FAIL or NOT-RUN exits non-zero.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { access, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { PNG } from 'pngjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const positional = process.argv.slice(2).filter(arg => !arg.startsWith('--'));
// An optional export path lets the live preview keep serving its own out/.
const out = positional[0] ? resolve(positional[0]) : join(repo, 'out');
const { chromium } = createRequire(import.meta.url)('../.claude/visual-qa/node_modules/playwright');
const manifest = JSON.parse(await readFile(join(repo, 'data/terrain/little-bighorn-1876/manifest.json'), 'utf8'));
const bounds = manifest.tiers.full.localBounds;
const temp = await mkdtemp(join(tmpdir(), 'd143-'));
console.log('Evidence', temp);

const SEED = 18760600;
const GHOST_INK = '#5b5446';
const TITLE_NAME = 'Little Bighorn';
const TITLE_CLOCK = 'JUNE 25, 1876 · SCENARIO CLOCK';
const GHOST_FIELDS = ['Strength', 'Formation', 'State', 'Morale', 'Order', 'Outcome'];
const VIEWPORTS = [[1280, 800], [1600, 1000]];
const NARROW = [[390, 844], [320, 568], [640, 400]];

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
// Must stay self-contained: Playwright serialises it into the page.
function observe() {
  const qa = window.qa = { seq: 0, requests: [], replies: [], errors: [], pointer: {}, titleDraws: [], destroyed: null };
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
        const { type, runId, requestId, state, scenario, events, message } = event.data;
        if (type === 'error') qa.errors.push(message);
        if (!state) return;
        const reply = { type, runId, requestId, tick: state.tick, seq: ++qa.seq };
        qa.replies.push(reply);
        if (scenario) {
          const { leaders, sides, units, variants, orders, terrain } = scenario;
          qa.scenario = {
            leaders, sides,
            units: units.map(({ id, name, sideId }) => ({ id, name, sideId })),
            variants: variants.map(v => v.id),
            orders: orders.map(({ id, historicalText }) => ({ id, historicalText })),
            landmarks: terrain.landmarks.map(({ id, name, position }) => ({ id, name, position })),
          };
        }
        // The run's own event index: keep every destruction for dynamic discovery.
        if (events) {
          qa.destroyed = { runId, total: events.length, events: events
            .filter(e => e.type === 'unit-destroyed')
            .map(({ sequence, tick, unitId, reason, outcome }) => ({ sequence, tick, unitId, reason, outcome })) };
        }
        const { units, leaders, believedPictures, engagements, couriers } = state;
        const ids = new Set([...units, ...couriers].map(u => u.id));
        const contacts = engagements.filter(e => e.active && e.unitIds.every(id => ids.has(id))).map(e => e.id);
        qa.snapshot = {
          reply, leaders, believedPictures, contacts,
          engagements: engagements.map(e => ({ id: e.id, active: e.active, state: e.state, unitIds: [...e.unitIds] })),
          couriers: couriers.map(c => ({ id: c.id, sideId: c.sideId,
            position: c.position ? { x: c.position.x, y: c.position.y } : null })),
          units: units.map(u => ({
            id: u.id, unitIndex: u.unitIndex, endState: u.endState, morale: u.moraleState,
            strength: Math.round(u.strengthAvailable) + ' / ' + Math.round(u.strengthTotal),
            position: { x: u.position.x, y: u.position.y },
            activeOrderId: u.activeOrderId ?? null, contactPending: u.pursuit?.contactEmitted === true,
            formation: u.formation, mounted: u.mounted,
          })),
        };
      });
    }
  };

  const proto = CanvasRenderingContext2D.prototype;
  const { setTransform, drawImage } = proto;
  proto.drawImage = function (...args) {
    const result = drawImage.apply(this, args);
    if (this.canvas.matches('.battle-map') && qa.frame) qa.frame.terrain = args.slice(1);
    return result;
  };
  proto.setTransform = function (...args) {
    const result = setTransform.apply(this, args);
    const canvas = this.canvas;
    if (!canvas.matches('.battle-map')) return result;
    const { clientWidth: width, clientHeight: height } = canvas;
    // #leader and the mode buttons live in the rail, which unmounts when closed.
    // Leader and mode cannot change while it is closed, so keep the last values.
    const previous = qa.frame;
    const frame = qa.frame = {
      seq: ++qa.seq, width, height, clock: document.querySelector('.clock')?.textContent ?? previous?.clock,
      leader: document.querySelector('#leader')?.value ?? previous?.leader ?? '',
      mode: document.querySelector('.segmented [aria-pressed=true]')?.textContent ?? previous?.mode ?? '',
      rail: Boolean(document.querySelector('.left-rail')),
      markers: [], clips: [], engagements: [], rings: [], texts: [], ghostFills: [], fillRects: [],
    };
    // Trace only this canvas. Track the active clip through nested save/restore.
    const stack = [];
    let pane = 'full';
    let box, circle, line, filled = false;
    this.save = function () { stack.push(pane); proto.save.call(this); };
    this.restore = function () { pane = stack.pop(); proto.restore.call(this); };
    this.beginPath = function () {
      box = circle = line = undefined;
      filled = false;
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
    this.fill = function (...args) {
      proto.fill.apply(this, args);
      filled = true;
      if (circle?.r === 6 && this.getLineDash().length) frame.ghostFills.push({ pane, x: circle.x, y: circle.y });
    };
    // Strength bars are fillRect calls at (x - 6, y + 8) under a unit centre.
    this.fillRect = function (x, y, w, h) {
      proto.fillRect.call(this, x, y, w, h);
      frame.fillRects.push({ pane, x, y, w, h });
    };
    this.fillText = function (text, x, y, ...rest) {
      proto.fillText.call(this, text, x, y, ...rest);
      const value = String(text);
      if (value.includes('Little Bighorn')) qa.titleDraws.push({ seq: frame.seq, text: value });
      // Same metrics the label layout uses: advance width, alignment, ascent, descent.
      const m = proto.measureText.call(this, value);
      const align = this.textAlign;
      const left = align === 'right' || align === 'end' ? x - m.width : align === 'center' ? x - m.width / 2 : x;
      frame.texts.push({
        pane, text: value, x, y, font: this.font, align, baseline: this.textBaseline,
        rect: { left, right: left + m.width, top: y - m.actualBoundingBoxAscent, bottom: y + m.actualBoundingBoxDescent },
      });
    };
    this.stroke = function (...args) {
      proto.stroke.apply(this, args);
      const color = this.strokeStyle;
      const alpha = +this.globalAlpha.toFixed(2);
      const dash = this.getLineDash();
      if (alpha === 0.74 || alpha === 0.46) frame.contours = true;
      if (circle?.r === 3.3) frame.engagements.push({ pane, x: circle.x, y: circle.y });
      if (circle && (circle.r === 13.5 || color === '#ffda69' || color === '#382e1d')) {
        frame.rings.push({ pane, x: circle.x, y: circle.y, r: circle.r, alpha, color, width: this.lineWidth });
      }
      // D143 ghost: a dashed r=6 ring. Capture before the alpha gate so a
      // wrong alpha fails G2 by name instead of disappearing from the count.
      if (circle?.r === 6 && dash.length) {
        frame.markers.push({ pane, color, alpha, ghost: true, shape: 'ghost', x: circle.x, y: circle.y,
          r: circle.r, dash, lineWidth: this.lineWidth, filled, arc: [circle.start, circle.end] });
        return;
      }
      if (alpha !== 0.94 && alpha !== 0.4) return;
      const marker = { pane, color, alpha, ghost: alpha === 0.4, dash, filled };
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

// Page-side readers. Each must stay self-contained.
function readTooltip(el) {
  const shown = sel => {
    const node = document.querySelector(sel);
    if (!node || node.closest('[hidden]')) return null;
    const r = node.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? r : null;
  };
  const rect = el.getBoundingClientRect();
  const stage = document.querySelector('.map-stage').getBoundingClientRect();
  const fields = Object.fromEntries([...el.querySelectorAll('dt')].map(dt =>
    [dt.textContent.trim(), dt.nextElementSibling.textContent.trim()]));
  const rail = shown('.left-rail');
  const panel = shown('.parameters-panel');
  const losses = shown('.losses-panel.open');
  const left = Math.max(rail ? rail.right : stage.left, stage.left);
  const right = Math.min(panel ? panel.left : stage.right, losses ? losses.left : stage.right, stage.right);
  const overflow = [...el.querySelectorAll('strong, span, b, dt, dd, p')].filter(item => {
    const r = item.getBoundingClientRect();
    return !r.width || !r.height || r.left < rect.left || r.right > rect.right ||
      r.top < rect.top || r.bottom > rect.bottom || item.scrollWidth > item.clientWidth + 1;
  }).map(item => item.textContent);
  return {
    id: el.dataset.unitId, contact: el.dataset.engagementId,
    ghost: el.classList.contains('ghost-tooltip'),
    title: el.querySelector('strong').textContent, text: el.innerText, fields, overflow,
    rect: rect.toJSON(), corridor: { left, right },
    inside: rect.left >= left && rect.top >= Math.max(0, stage.top) &&
      rect.right <= right && rect.bottom <= Math.min(innerHeight, stage.bottom) &&
      el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1,
  };
}

function readChrome(canvas) {
  const c = canvas.getBoundingClientRect();
  const selectors = ['.left-rail', '.rail-tab', '.parameters-panel', '.parameters-tab', '.losses-panel',
    '.map-tools', '.map-title', '.scale-ruler'];
  const rects = [];
  for (const sel of selectors) {
    for (const el of document.querySelectorAll(sel)) {
      if (el.closest('[hidden]')) continue;
      const r = el.getBoundingClientRect();
      if (!(r.width > 0 && r.height > 0)) continue;
      rects.push({ sel, left: r.left - c.left, top: r.top - c.top, right: r.right - c.left, bottom: r.bottom - c.top });
    }
  }
  return rects;
}

function readLayout() {
  const shown = sel => {
    const node = document.querySelector(sel);
    if (!node || node.closest('[hidden]')) return null;
    const r = node.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? r.toJSON() : null;
  };
  const tab = document.querySelector('.parameters-tab');
  const panel = document.querySelector('#parameters-panel');
  const tabRect = shown('.parameters-tab');
  const hit = tabRect && document.elementFromPoint(tabRect.x + tabRect.width / 2, tabRect.y + tabRect.height / 2);
  return {
    viewport: { width: innerWidth, height: innerHeight },
    canvas: shown('.battle-map'), rail: shown('.left-rail'), railTab: shown('.rail-tab'),
    panel: shown('#parameters-panel'), losses: shown('.losses-panel.open'), title: shown('.map-title'),
    tab: tabRect, tabPresent: Boolean(tab), tabReachable: Boolean(hit && tab.contains(hit)),
    expanded: tab?.getAttribute('aria-expanded') ?? null, label: tab?.getAttribute('aria-label') ?? null,
    controls: tab?.getAttribute('aria-controls') ?? null,
    panelPresent: Boolean(panel), panelHidden: panel ? panel.hidden : null,
    panelDisplay: panel ? getComputedStyle(panel).display : null,
    focused: Boolean(tab) && document.activeElement === tab,
    titleName: document.querySelector('.map-title-name')?.textContent ?? null,
    titleClock: document.querySelector('.map-title-clock')?.textContent ?? null,
  };
}

// D141 control reachability, plus the new parameters tab.
function inspectControls() {
  const panel = document.querySelector('.parameters-panel');
  panel.scrollTop = 0;
  const targets = document.querySelectorAll([
    '#simulation-seed', '.variant-option input', '.reset-baseline', '.accuracy-open', '.roster-note',
    '.map-tools > button', '.losses-heading', '#leader', '.segmented button', '.viewshed-toggle',
    '.index-heading', '.timeline button', '.timeline input', '.parameters-tab',
  ].join(','));
  const hits = [...targets].map(el => {
    if (panel.contains(el)) el.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return { name: el.id || el.getAttribute('aria-label') || el.labels?.[0]?.innerText || el.innerText,
      reachable: el.contains(hit), scrollTop: panel.scrollTop, rect: r.toJSON() };
  });
  panel.scrollTop = 0;
  return { hits, scrollHeight: panel.scrollHeight, clientHeight: panel.clientHeight };
}

const clock = tick => new Date((360 + tick) * 30000).toISOString().slice(11, tick % 2 ? 19 : 16);
const samePoint = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < 0.001;
const intersects = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const overlapArea = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
const markerBox = p => ({ left: p.x - 9, top: p.y - 9, right: p.x + 9, bottom: p.y + 12 });

// Screen point of local metres, from the painted terrain (drawImage origin and size).
function projector(terrain) {
  const [tx, ty, tw, th] = terrain;
  const sx = tw / (bounds.maxX - bounds.minX);
  const sy = th / (bounds.maxY - bounds.minY);
  return p => ({ x: tx + (p.x - bounds.minX) * sx, y: ty + (bounds.maxY - p.y) * sy });
}

function expectedOrder(scenario, unit) {
  if (unit.contactPending) return 'Contact pending';
  const order = unit.activeOrderId ? scenario.orders.find(o => o.id === unit.activeOrderId) : undefined;
  if (!order) return 'Holding';
  return order.historicalText && !order.historicalText.startsWith('BASELINE')
    ? order.historicalText : order.id.replaceAll('-', ' ');
}

// WB3/WB4 expectation: Reality = every active contact with both live ends;
// Belief = contacts with exactly one friendly end whose enemy end is spotted,
// anchored at the friendly live position and the enemy lastSeenPos.
function expectedEncounters(view, scenario, state, side, project) {
  const entities = new Map();
  for (const u of state.units) entities.set(u.id, { position: u.position, sideId: scenario.units[u.unitIndex].sideId });
  for (const c of state.couriers) entities.set(c.id, { position: c.position, sideId: c.sideId });
  const picture = (side && state.believedPictures[side]) || {};
  const list = [];
  const push = (engagement, from, to, anchoredEnemyId) => {
    const a = project(from);
    const b = project(to);
    list.push({ id: engagement.id, unitIds: engagement.unitIds, anchoredEnemyId,
      x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  };
  for (const engagement of state.engagements) {
    if (!engagement.active) continue;
    const ends = engagement.unitIds.map(id => entities.get(id));
    if (view === 'reality') {
      if (ends[0]?.position && ends[1]?.position) push(engagement, ends[0].position, ends[1].position);
      continue;
    }
    if (!side) continue;
    const friendly = ends.map(end => end?.sideId === side);
    if (friendly.filter(Boolean).length !== 1) continue;
    const f = friendly.indexOf(true);
    const k = 1 - f;
    const enemyId = engagement.unitIds[k];
    const contact = picture[enemyId];
    if (contact?.status !== 'spotted' || !ends[f]?.position) continue;
    const points = [];
    points[f] = ends[f].position;
    points[k] = contact.lastSeenPos;
    push(engagement, points[0], points[1], enemyId);
  }
  return list;
}

// Reconstruct each pane's draw list from the worker picture. Never throws:
// issues are recorded per category so one defect cannot hide the other checks.
function inspectFrame(frame, scenario, state) {
  const issues = [];
  const { width, height, mode, leader, markers, clips } = frame;
  const split = mode === 'split';
  const half = width / 2;
  const expectedClips = split ? [{ x: 0, y: 0, w: half, h: height }, { x: half, y: 0, w: half, h: height }] : [];
  if (!isDeepStrictEqual(clips, expectedClips)) issues.push({ kind: 'clips', clips, expectedClips });
  const side = scenario.leaders.find(l => l.id === leader)?.sideId;
  const own = unit => scenario.units[unit.unitIndex].sideId === side;
  const picture = (side && state.believedPictures[side]) || {};
  const project = projector(frame.terrain);
  const panes = [];
  const targets = [];
  const ghosts = [];
  const encounters = [];
  for (const view of split ? ['reality', 'belief'] : [mode]) {
    const pane = split ? view : 'full';
    const reality = view === 'reality';
    const [lo, hi] = !split ? [0, width] : reality ? [0, half] : [half, width];
    const visible = state.units.filter(u => reality || (side && (own(u) || picture[u.id])))
      .sort((a, b) => a.id.localeCompare(b.id));
    const drawn = markers.filter(m => m.pane === pane);
    panes.push({ view, shown: drawn.length, expected: visible.length,
      ghosts: drawn.filter(m => m.shape === 'ghost').length });
    if (drawn.length !== visible.length) {
      issues.push({ kind: 'markers', view, message: 'marker count', drawn: drawn.length, expected: visible.length });
    } else {
      for (const [i, unit] of visible.entries()) {
        const source = scenario.units[unit.unitIndex];
        const marker = drawn[i];
        const enemyBelief = !reality && !own(unit);
        const ghost = enemyBelief && picture[unit.id]?.status === 'lastKnown';
        const perspective = reality ? 'reality' : !enemyBelief ? 'friendly' : ghost ? 'ghost' : 'spotted-enemy';
        const shape = ghost ? 'ghost' : unit.endState === 'DESTROYED' ? 'terminal' :
          source.sideId === 'us-7th-cavalry' ? 'square' : 'diamond';
        const color = ghost ? GHOST_INK : scenario.sides.find(s => s.id === source.sideId).color;
        const problems = [];
        if (marker.ghost !== ghost) problems.push('ghost flag ' + marker.ghost + ' != ' + ghost);
        if (marker.shape !== shape) problems.push('shape ' + marker.shape + ' != ' + shape);
        if (marker.color !== color) problems.push('colour ' + marker.color + ' != ' + color);
        if (problems.length) issues.push({ kind: ghost || marker.ghost ? 'ghost' : 'markers', view, id: unit.id, problems });
        if (ghost) {
          // G2: r=6, alpha 0.4, neutral ink, dashed, no fill, and no live glyph,
          // formation glyph or strength bar at that centre.
          const g2 = [];
          if (marker.r !== 6) g2.push('radius ' + marker.r);
          if (marker.alpha !== 0.4) g2.push('alpha ' + marker.alpha);
          if (marker.color !== GHOST_INK) g2.push('ink ' + marker.color);
          if (!marker.dash?.length) g2.push('not dashed');
          if (marker.filled) g2.push('filled path');
          if (frame.ghostFills.some(f => f.pane === pane && samePoint(f, marker))) g2.push('fill at ring');
          const live = markers.filter(m => m.pane === pane && m.shape !== 'ghost' && samePoint(m, marker));
          if (live.length) g2.push('live glyph at centre: ' + live.map(m => m.shape).join(','));
          const glyphText = frame.texts.filter(t => t.pane === pane && /\b8px\b/.test(t.font) &&
            Math.abs(t.x - marker.x) < 1e-6 && Math.abs(t.y - (marker.y - 0.5)) < 1e-6).map(t => t.text);
          if (glyphText.length) g2.push('formation glyph at centre: ' + glyphText.join(','));
          const strengthBars = frame.fillRects.filter(r => r.pane === pane &&
            Math.abs(r.x - (marker.x - 6)) < 1e-6 && Math.abs(r.y - (marker.y + 8)) < 1e-6);
          if (strengthBars.length) g2.push('strength bar at centre: ' + strengthBars.length + ' fillRect');
          ghosts.push({ id: unit.id, view, x: marker.x, y: marker.y, alpha: marker.alpha, color: marker.color,
            dash: marker.dash, lineWidth: marker.lineWidth, filled: marker.filled, glyphText,
            strengthBars: strengthBars.length, problems: g2 });
          if (g2.length) issues.push({ kind: 'ghost', view, id: unit.id, problems: g2 });
        }
        const inside = marker.x >= lo && marker.x < hi && marker.y >= 0 && marker.y < height;
        targets.push({ id: unit.id, view, pane, x: marker.x, y: marker.y, shape: marker.shape,
          ghost: marker.ghost, inside, enemyBelief, perspective });
      }
    }
    const expected = expectedEncounters(view, scenario, state, side, project);
    const dots = frame.engagements.filter(e => e.pane === pane);
    if (dots.length !== expected.length) {
      issues.push({ kind: 'encounters', view, message: 'dot count', drawn: dots.length, expected: expected.length,
        ids: expected.map(e => e.id) });
    } else {
      for (const [i, e] of expected.entries()) {
        const d = dots[i];
        if (Math.abs(d.x - e.x) > 1e-6 || Math.abs(d.y - e.y) > 1e-6) {
          issues.push({ kind: 'encounters', view, id: e.id, drawn: d, expected: { x: e.x, y: e.y } });
        }
      }
    }
    for (const [i, e] of expected.entries()) {
      const x = dots.length === expected.length ? dots[i].x : e.x;
      const y = dots.length === expected.length ? dots[i].y : e.y;
      encounters.push({ ...e, x, y, view, pane, inPane: x >= lo && x < hi && y >= 0 && y < height });
    }
  }
  return { side, panes, targets, ghosts, encounters, issues };
}

function verifyUnitTooltip(target, tip, scenario, state) {
  const unit = state.units.find(u => u.id === target.id);
  const source = scenario.units[unit.unitIndex];
  const label = target.view + ' ' + target.perspective + ' ' + target.id;
  assert.equal(tip.id, target.id, label + ' got ' + tip.title);
  assert.equal(tip.title, source.name, label);
  const assignment = 'Commander' in tip.fields || 'Contingent' in tip.fields || /scenario assignment/i.test(tip.text);
  switch (target.perspective) {
    case 'ghost':
      assert.equal(tip.ghost, true, label + ' ghost-tooltip class');
      assert.match(tip.text, /last seen/i, label);
      assert(!assignment, label + ' ghost shows Commander/Contingent');
      for (const field of GHOST_FIELDS) assert.equal(tip.fields[field], 'Unknown', label + ' ' + field);
      break;
    case 'spotted-enemy':
      assert.equal(tip.ghost, false, label);
      assert.doesNotMatch(tip.text, /last seen/i, label);
      assert(!assignment, label + ' enemy shows Commander/Contingent');
      assert.equal(tip.fields.Order, 'Unknown', label + ' Order');
      break;
    default:
      assert.equal(tip.ghost, false, label);
      assert.doesNotMatch(tip.text, /last seen/i, label);
      assert.notEqual(tip.fields.Order, 'Unknown', label + ' live Order redacted');
      assert(tip.fields.Order, label + ' Order missing');
  }
}

function createSession(page, record) {
  const prefix = record.width + 'x' + record.height + '-' + record.group + '-';
  const slider = page.locator('[aria-label="Simulation time"]');
  const canvas = page.locator('.battle-map');
  const tooltip = page.locator('[role="tooltip"]');
  const s = {
    page, slider, canvas, tooltip, tick: 0, mode: 'reality', leader: '', runId: 0,
    request: undefined, state: undefined, scenario: undefined, frame: undefined, map: undefined,
    ghostsChecked: 0, frames: 0,
  };
  const issueLog = record.issues = { clips: [], markers: [], ghost: [], encounters: [] };
  page.setDefaultTimeout(120000);
  page.on('pageerror', error => record.errors.push(String(error)));
  page.on('console', msg => { if (msg.type() === 'error') record.errors.push(msg.text()); });

  s.sequence = () => page.evaluate(() => window.qa.seq);
  s.settle = () => page.evaluate(() => new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  s.shot = async name => {
    const file = prefix + name + '.png';
    const png = await page.screenshot({ path: join(temp, file) });
    record.images.push(file);
    return png;
  };

  s.paint = async (after, expectedWidth) => {
    await page.waitForFunction(({ after, time, mode, leader, expectedWidth }) => {
      const { frame: f, errors } = window.qa;
      return errors.length || (f?.seq > after && f.terrain && f.contours && f.markers.length &&
        f.mode === mode && f.leader === leader && f.clock === time &&
        (!expectedWidth || f.width === expectedWidth));
    }, { after, time: clock(s.tick), mode: s.mode, leader: s.leader, expectedWidth });
    await s.settle();
    const current = await page.evaluate(() => {
      const { frame, snapshot, requests, errors } = window.qa;
      return { frame, reply: snapshot.reply, request: requests.findLast(r => r.type !== 'viewshed'), errors };
    });
    assert.deepEqual(current.errors, []);
    assert.deepEqual(current.request, s.request);
    assert.deepEqual(current.reply, s.state.reply);
    s.frame = current.frame;
    assert(s.frame.seq > after && s.frame.seq > s.state.reply.seq && s.frame.terrain && s.frame.contours);
    if (expectedWidth) assert.equal(s.frame.width, expectedWidth);
    assert.equal(s.frame.mode, s.mode);
    assert.equal(s.frame.leader, s.leader);
    assert.equal(s.frame.clock, clock(s.tick));
    assert.equal(await slider.inputValue(), String(s.tick));
    assert.equal(await slider.getAttribute('aria-valuetext'), clock(s.tick));
    assert.equal(await page.locator('.play').textContent(), 'PLAY');
    s.map = inspectFrame(s.frame, s.scenario, s.state);
    s.frames++;
    s.ghostsChecked += s.map.ghosts.length;
    for (const issue of s.map.issues) {
      const log = issueLog[issue.kind];
      if (log.length < 25) log.push({ tick: s.tick, mode: s.mode, leader: s.leader, seq: s.frame.seq, ...issue });
    }
  };

  // Tolerant wait for a repaint caused by chrome changes (rail, parameters).
  s.afterRepaint = async (before, timeout = 5000) => {
    try {
      await page.waitForFunction(b => window.qa.errors.length || window.qa.frame?.seq > b, before, { timeout });
    } catch {
      await s.settle();
      return false;
    }
    await s.paint(before);
    return true;
  };

  s.snapshot = async (before, type) => {
    if (type === 'init') s.runId++;
    await page.waitForFunction(({ before, type, runId, tick }) => {
      const { requests, snapshot, errors } = window.qa;
      const r = requests.findLast(r => r.type !== 'viewshed');
      const reply = snapshot?.reply;
      return errors.length || (r?.seq > before && r.type === type && r.tick === tick && r.runId === runId &&
        reply?.seq > r.seq && reply.runId === runId && reply.tick === tick &&
        (type === 'init' ? reply.type === 'ready' : reply.type === 'state' &&
          Number.isInteger(r.requestId) && r.requestId > 0 && reply.requestId === r.requestId));
    }, { before, type, runId: s.runId, tick: s.tick });
    const payload = await page.evaluate(() => {
      const { requests, snapshot, scenario, errors } = window.qa;
      return { request: requests.findLast(r => r.type !== 'viewshed'), snapshot, scenario, errors };
    });
    assert.deepEqual(payload.errors, []);
    s.request = payload.request;
    s.state = payload.snapshot;
    s.scenario = payload.scenario;
    if (type === 'init') {
      assert.equal(s.request.seed, SEED);
      assert.deepEqual(s.request.variantIds, []);
      assert.equal(await page.locator('#simulation-seed').inputValue(), String(SEED));
    }
    await s.paint(s.state.reply.seq);
  };

  s.start = async ({ tick, leader, mode }) => {
    s.tick = tick;
    s.leader = leader;
    s.mode = mode;
    await page.addInitScript(observe);
    const url = new URL('http://127.0.0.1:' + server.address().port + '/');
    url.search = new URLSearchParams({ tick: String(tick), leader, mode }).toString();
    const response = await page.goto(url.href);
    assert.equal(response.status(), 200);
    await s.snapshot(0, 'init');
    await page.locator('.left-rail').waitFor();
  };

  s.seek = async next => {
    if (next === s.tick) return;
    const before = await s.sequence();
    s.tick = next;
    await slider.fill(String(next));
    await s.snapshot(before, 'seek');
  };

  s.maxTick = async () => Number(await slider.getAttribute('max'));

  s.change = async (nextMode, nextLeader = s.leader) => {
    if (nextLeader !== s.leader) {
      const before = await s.sequence();
      s.leader = nextLeader;
      await page.locator('#leader').selectOption(nextLeader);
      await s.paint(before);
    }
    if (nextMode !== s.mode) {
      const before = await s.sequence();
      s.mode = nextMode;
      await page.locator('.segmented button').filter({ hasText: nextMode }).click();
      await s.paint(before);
    }
  };

  s.pan = async (dx, dy) => {
    if (!dx && !dy) return;
    const before = await s.sequence();
    const box = await canvas.boundingBox();
    const x = box.x + s.frame.width / 2, y = box.y + Math.floor(s.frame.height / 2);
    const [left, top] = s.frame.terrain;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy);
    await page.mouse.up();
    await s.paint(before);
    assert(samePoint({ x: left + dx, y: top + dy }, { x: s.frame.terrain[0], y: s.frame.terrain[1] }), 'pan delta');
  };

  s.resetView = async () => {
    const before = await s.sequence();
    await page.locator('.map-tools button').filter({ hasText: 'Reset view' }).click();
    await s.paint(before);
  };

  s.locate = p => canvas.evaluate((el, { x, y }) => {
    const r = el.getBoundingClientRect();
    return { x: x + r.left, y: y + r.top, clear: document.elementFromPoint(x + r.left, y + r.top) === el };
  }, { x: p.x, y: p.y });

  s.point = async (p, label = '') => {
    const center = await s.locate(p);
    assert(center.clear, prefix + s.tick + ' ' + s.mode + ' covered point ' + (p.id ?? p.x + ',' + p.y) + ' ' + label);
    return center;
  };

  s.read = async () => {
    await tooltip.waitFor({ timeout: 5000 });
    await s.settle();
    const tip = await tooltip.evaluate(readTooltip);
    assert(tip.inside, 'Clipped tooltip ' + JSON.stringify(tip));
    assert.deepEqual(tip.overflow, [], 'Overflow within ' + tip.title);
    return tip;
  };

  // A mouse leaving the canvas dismisses hover; a touch tooltip needs a mouse
  // move over an empty part of the canvas first.
  s.clear = async () => {
    await page.mouse.move(0, 0);
    try {
      await tooltip.waitFor({ state: 'detached', timeout: 1500 });
      return;
    } catch {
      // Fall through: enter the canvas away from every target, then leave.
    }
    const free = await canvas.evaluate((el, points) => {
      const r = el.getBoundingClientRect();
      for (let y = 80; y < el.clientHeight - 80; y += 23) {
        for (let x = 20; x < el.clientWidth - 20; x += 23) {
          if (document.elementFromPoint(r.left + x, r.top + y) !== el) continue;
          if (points.some(p => Math.hypot(p.x - x, p.y - y) <= 14)) continue;
          return { x: r.left + x, y: r.top + y };
        }
      }
      return null;
    }, [...(s.map?.targets ?? []), ...(s.map?.encounters ?? [])].map(({ x, y }) => ({ x, y })));
    if (free) {
      await page.mouse.move(free.x, free.y);
      await s.settle();
    }
    await page.mouse.move(0, 0);
    await tooltip.waitFor({ state: 'detached', timeout: 5000 });
  };

  s.verifyFrame = async () => {
    const current = await page.evaluate(() => {
      const { snapshot, frame, errors } = window.qa;
      return { reply: snapshot.reply, seq: frame.seq, errors };
    });
    assert.deepEqual(current, { reply: s.state.reply, seq: s.frame.seq, errors: [] });
    assert.deepEqual(record.errors, []);
  };

  // Pane-scoped mirror of mapHitsAt: markers and encounters are eligible only in
  // the pointer's pane, with centres inside that pane, visible and within radius.
  s.evalHitsAt = actual => canvas.evaluate((el, { targets, encounters, actual, mode }) => {
    const r = el.getBoundingClientRect();
    const width = el.clientWidth;
    const split = mode === 'split';
    const half = width / 2;
    const pane = split ? (actual.x < half ? 'reality' : 'belief') : mode;
    const lo = !split ? -Infinity : pane === 'reality' ? 0 : half;
    const hi = !split ? Infinity : pane === 'reality' ? half : width;
    const visible = p => document.elementFromPoint(r.left + p.x, r.top + p.y) === el;
    const onGlyph = (p, m) => {
      const dx = Math.abs(p.x - m.x);
      const dy = Math.abs(p.y - m.y);
      switch (m.shape) {
        case 'square': return Math.max(dx, dy) <= 5;
        case 'diamond': return dx + dy <= 6;
        case 'terminal': return Math.hypot(dx, dy) <= 5;
        case 'ghost': return Math.hypot(dx, dy) <= 6;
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
      if (!m.inside || (split && m.view !== pane)) return [];
      const distance = Math.hypot(m.x - actual.x, m.y - actual.y);
      return distance <= 12 && visible(m) ? [{ ...m, index: i, distance, onGlyph: onGlyph(actual, m) }] : [];
    });
    const eligible = encounters.flatMap((e, i) => {
      if (split && e.view !== pane) return [];
      if (e.x < lo || e.x >= hi) return [];
      const distance = Math.hypot(e.x - actual.x, e.y - actual.y);
      return distance <= 11 && visible(e) ? [{ ...e, index: i, distance }] : [];
    });
    const glyph = nearest(actual, markers.filter(m => m.onGlyph), 12);
    const marker = glyph ?? nearest(actual, markers, 12);
    const encounter = nearest(actual, eligible, 11);
    const coincident = encounter ? eligible.filter(e => Math.hypot(e.x - encounter.x, e.y - encounter.y) < 1e-6) : [];
    const tied = encounter ? eligible.filter(e => Math.abs(e.distance - encounter.distance) < 1e-9) : [];
    return {
      pane, markers, encounters: eligible, glyph, marker, encounter, coincident, tied,
      hover: glyph ? { kind: 'unit', target: glyph }
        : encounter ? { kind: 'engagement', target: encounter }
          : marker ? { kind: 'unit', target: marker } : null,
      press: encounter ? { kind: 'engagement', target: encounter }
        : marker ? { kind: 'unit', target: marker } : null,
    };
  }, { targets: s.map.targets, encounters: s.map.encounters, actual, mode: s.mode });

  s.verifyHit = async (predicted, tip) => {
    if (predicted.kind === 'unit') verifyUnitTooltip(predicted.target, tip, s.scenario, s.state);
    else assert.equal(tip.contact, predicted.target.id, 'expected encounter ' + predicted.target.id + ', got ' + tip.contact);
  };

  // Real pointer hover at a target centre. The tooltip must match the
  // pane-scoped prediction from the delivered pointer coordinates.
  s.probe = async (target, { keep = false } = {}) => {
    await s.clear();
    const center = await s.point(target);
    const before = await s.sequence();
    await page.mouse.move(center.x, center.y);
    const actual = await page.evaluate(() => window.qa.pointer.pointermove);
    assert(actual && actual.seq > before, 'Expected delivered pointermove for ' + (target.id ?? 'point'));
    const hits = await s.evalHitsAt(actual);
    let tip = null;
    if (hits.hover) {
      tip = await s.read();
      await s.verifyHit(hits.hover, tip);
    } else {
      await s.settle();
      assert.equal(await tooltip.count(), 0, 'Tooltip opened with no eligible hover target');
    }
    if (!keep) await s.clear();
    const predicted = hits.hover && { kind: hits.hover.kind, id: hits.hover.target.id };
    return { id: target.id, center, actual, predicted, tip,
      matched: predicted?.kind === 'unit' && predicted.id === target.id };
  };

  s.touchTap = async target => {
    const center = await s.point(target);
    const tapPoint = { x: Math.round(center.x), y: Math.round(center.y) };
    const before = await s.sequence();
    await page.touchscreen.tap(tapPoint.x, tapPoint.y);
    const actual = await page.evaluate(() => window.qa.pointer.pointerup);
    assert(actual && actual.seq > before, 'Expected delivered touch pointerup');
    const hits = await s.evalHitsAt(actual);
    assert(hits.press, 'Expected a press target under the touch');
    const tip = await s.read();
    await s.verifyHit(hits.press, tip);
    return { center: tapPoint, actual, predicted: { kind: hits.press.kind, id: hits.press.target.id }, tip };
  };

  s.layout = () => page.evaluate(readLayout);

  s.toggleParameters = async (how, expectOpen) => {
    const tab = page.locator('.parameters-tab');
    assert.equal(await tab.count(), 1, '.parameters-tab missing');
    const before = await s.sequence();
    if (how === 'click') await tab.click({ timeout: 10000 });
    else {
      await tab.focus();
      await page.keyboard.press(how);
    }
    await page.waitForFunction(open =>
      document.querySelector('.parameters-tab')?.getAttribute('aria-expanded') === String(open), expectOpen,
    { timeout: 5000 });
    const repainted = await s.afterRepaint(before);
    return { how, repainted, ...await s.layout() };
  };

  s.toggleRail = async expectOpen => {
    const before = await s.sequence();
    await page.locator('.rail-tab').click();
    await page.waitForFunction(open =>
      document.querySelector('.rail-tab')?.getAttribute('aria-expanded') === String(open), expectOpen,
    { timeout: 5000 });
    return s.afterRepaint(before);
  };

  // First target (preferred ids first) whose centre is inside its pane and reachable.
  s.reachable = async (filter, preferred = []) => {
    const rank = t => preferred.includes(t.id) ? preferred.indexOf(t.id) : preferred.length;
    const pool = s.map.targets.filter(t => t.inside && filter(t)).sort((a, b) => rank(a) - rank(b));
    for (const t of pool) if ((await s.locate(t)).clear) return t;
    return undefined;
  };

  return s;
}

// ---------------------------------------------------------------- WB1-WB7
async function whiteBull(s, g) {
  await g.setup(() => s.start({ tick: 1724, leader: 'custer', mode: 'reality' }));
  const { page, tooltip } = s;

  await g.step('WB1', async () => {
    const marker = await s.reachable(() => true, ['co-i']);
    assert(marker, 'Expected a reachable marker at 1724');
    const open = await s.probe(marker, { keep: true });
    assert(open.tip, 'Expected an open hover tooltip before the seek');
    const before = await s.sequence();
    s.tick = 1415;
    await s.slider.fill('1415');
    await s.snapshot(before, 'seek');
    await tooltip.waitFor({ state: 'detached', timeout: 5000 });
    await s.settle();
    assert.equal(await tooltip.count(), 0, 'Hover tooltip leaked across 1724->1415 seek');
    return { hovered: open.predicted, from: 1724, to: 1415 };
  });

  // WB2-WB7 must run at 1415 even if WB1 failed before its seek.
  await g.setup(async () => {
    if (s.tick !== 1415) {
      await s.clear();
      await s.seek(1415);
    }
    assert.equal(s.state.reply.tick, 1415);
    await s.change('split', 'white-bull');
  });
  const side = s.map.side;
  const reality = () => s.map.encounters.filter(e => e.view === 'reality');
  const belief = () => s.map.encounters.filter(e => e.view === 'belief');

  await g.step('WB2', async () => {
    const half = s.frame.width / 2;
    assert.deepEqual(s.frame.clips, [
      { x: 0, y: 0, w: half, h: s.frame.height }, { x: half, y: 0, w: half, h: s.frame.height },
    ]);
    return { clips: s.frame.clips };
  });

  await g.step('WB3', async () => {
    const issues = s.map.issues.filter(i => i.kind === 'encounters' && i.view === 'reality');
    assert.deepEqual(issues, [], 'Reality encounter dots');
    assert.deepEqual(reality().map(e => e.id), s.state.contacts, 'Reality dots in state.engagements order');
    return { count: reality().length, dots: reality().map(({ id, x, y, inPane }) => ({ id, x, y, inPane })) };
  });

  await g.step('WB4', async () => {
    assert(side, 'White Bull has no side');
    const issues = s.map.issues.filter(i => i.kind === 'encounters' && i.view === 'belief');
    assert.deepEqual(issues, [], 'Belief encounter dots');
    const picture = s.state.believedPictures[side] ?? {};
    const sideOf = id => {
      const unit = s.state.units.find(u => u.id === id);
      return unit ? s.scenario.units[unit.unitIndex].sideId : s.state.couriers.find(c => c.id === id)?.sideId;
    };
    const contacts = s.state.engagements.filter(e => e.active).map(e => ({
      id: e.id, unitIds: e.unitIds, sides: e.unitIds.map(sideOf),
      enemyStatus: e.unitIds.map(id => sideOf(id) === side ? 'friendly' : picture[id]?.status ?? 'absent'),
    }));
    for (const dot of belief()) {
      assert.equal(picture[dot.anchoredEnemyId]?.status, 'spotted', dot.id + ' anchored on an unspotted enemy');
      assert(reality().some(e => e.id === dot.id), dot.id + ' Belief dot without a Reality contact');
    }
    return { side, count: belief().length, dots: belief().map(({ id, anchoredEnemyId, x, y, inPane }) =>
      ({ id, anchoredEnemyId, x, y, inPane })), contacts };
  });

  await g.step('WB5', async () => {
    await s.clear();
    let first;
    for (const e of s.map.encounters) {
      if (!e.inPane) continue;
      const at = await s.locate(e);
      if (at.clear) {
        first = { ...e, clientX: at.x, clientY: at.y };
        break;
      }
    }
    assert(first, 'Expected a reachable in-pane contact at White Bull Split 1415');
    const beforeMove = await s.sequence();
    await page.mouse.move(first.clientX, first.clientY);
    const actualMove = await page.evaluate(() => window.qa.pointer.pointermove);
    assert(actualMove && actualMove.seq > beforeMove, 'Expected delivered pointermove at White Bull Split 1415');
    const moveHits = await s.evalHitsAt(actualMove);
    assert(moveHits.hover, 'Expected a hover target at the contact centre');
    const hoverTip = await s.read();
    await s.verifyHit(moveHits.hover, hoverTip);
    const companyG = moveHits.markers.find(m => m.id === 'co-g' && m.onGlyph);
    if (companyG && moveHits.glyph?.id === 'co-g') assert.equal(hoverTip.id, 'co-g', 'Expected Company G hover');
    const beforeUp = await s.sequence();
    await page.mouse.down();
    await page.mouse.up();
    const actualUp = await page.evaluate(() => window.qa.pointer.pointerup);
    assert(actualUp && actualUp.seq > beforeUp, 'Expected delivered pointerup at White Bull Split 1415');
    const upHits = await s.evalHitsAt(actualUp);
    assert(upHits.encounter, 'Expected a same-pane eligible encounter on click');
    await page.locator('[role=tooltip][data-engagement-id]').waitFor({ timeout: 5000 });
    const clickTip = await s.read();
    assert.equal(clickTip.contact, upHits.encounter.id,
      'Encounter mismatch: expected ' + upHits.encounter.id + ' in ' + upHits.pane + ' pane, got ' + clickTip.contact +
      ' (eligible=' + JSON.stringify(upHits.encounters.map(e => ({ id: e.id, view: e.view, d: e.distance }))) + ')');
    assert.equal(clickTip.title, 'Active contact');
    assert(clickTip.fields.Units);
    await s.shot('white-bull-split-1415');
    await s.clear();
    return {
      first: { id: first.id, view: first.view, x: first.x, y: first.y }, actualMove, actualUp, pane: upHits.pane,
      companyGPaintedOnGlyph: Boolean(companyG), hover: { kind: moveHits.hover.kind, id: moveHits.hover.target.id },
      click: clickTip.contact, expected: upHits.encounter.id, coincident: upHits.coincident.map(e => e.id),
      tied: upHits.tied.map(e => e.id), eligible: upHits.encounters.map(e => ({ id: e.id, view: e.view, d: e.distance })),
    };
  });

  await g.step('WB6', async () => {
    const beliefIds = new Set(belief().map(e => e.id));
    const candidates = reality().filter(e => !beliefIds.has(e.id));
    if (!candidates.length) {
      return { unavailable: true, reason: 'no Reality-only contact at White Bull Split 1415',
        reality: reality().map(e => e.id), belief: [...beliefIds] };
    }
    const contact = candidates[0];
    const seam = s.frame.width / 2;
    await s.clear();
    await s.pan(Math.round(seam - 4 - contact.x), Math.round(s.frame.height / 2 - contact.y));
    const dot = reality().find(e => e.id === contact.id);
    assert(dot, 'Reality-only contact disappeared after pan');
    assert(!belief().some(e => e.id === contact.id), 'Reality-only contact gained a Belief dot');
    assert(seam - dot.x > 0 && seam - dot.x <= 6, 'Expected dot within 6px left of seam, got ' + (seam - dot.x));
    // Positive control: a press on the dot in Reality opens the predicted contact.
    const at = await s.point(dot, 'Reality-only dot');
    const beforeDown = await s.sequence();
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.up();
    const up = await page.evaluate(() => window.qa.pointer.pointerup);
    assert(up && up.seq > beforeDown, 'Expected delivered pointerup on the Reality dot');
    const controlHits = await s.evalHitsAt(up);
    assert(controlHits.press, 'Expected a press target at the Reality dot');
    const controlTip = await s.read();
    await s.verifyHit(controlHits.press, controlTip);
    const control = { predicted: { kind: controlHits.press.kind, id: controlHits.press.target.id }, tip: controlTip.contact ?? controlTip.id };
    if (controlHits.press.kind === 'engagement' && controlHits.press.target.id === contact.id) {
      assert.equal(controlTip.contact, contact.id, 'Positive control did not open the Reality-only contact');
    }
    const probes = [];
    for (const [label, x] of [['at-seam', seam], ['seam+4', seam + 4]]) {
      const probe = { x, y: Math.round(dot.y) };
      const p = await s.point(probe, label);
      await page.mouse.move(p.x, p.y);
      await s.settle();
      const hovered = await page.locator('[role=tooltip][data-engagement-id="' + contact.id + '"]').count();
      assert.equal(hovered, 0, contact.id + ' leaked across the seam on hover at ' + label);
      await page.mouse.down();
      await page.mouse.up();
      await s.settle();
      const clicked = await page.locator('[role=tooltip][data-engagement-id="' + contact.id + '"]').count();
      assert.equal(clicked, 0, contact.id + ' leaked across the seam on click at ' + label);
      const opened = await s.tooltip.count() ? await s.tooltip.evaluate(el => el.dataset.engagementId ?? el.dataset.unitId) : null;
      probes.push({ label, probe, distance: Math.hypot(probe.x - dot.x, probe.y - dot.y), opened });
    }
    await s.shot('white-bull-seam-reality-only');
    await s.clear();
    return { contact: contact.id, seam, dot: { x: dot.x, y: dot.y }, control, probes };
  });

  await g.step('WB7', async () => {
    await s.verifyFrame();
    return { seq: s.frame.seq, reply: s.state.reply };
  });
}

// ---------------------------------------------------------------- G2-G3
async function ghosts(s, g) {
  // A Belief/Split URL preset enables the viewshed overlay; start in Reality and
  // switch through the mode buttons so the map canvas stays the hit target.
  await g.setup(() => s.start({ tick: 1415, leader: 'white-bull', mode: 'reality' }));
  const end = await s.maxTick();
  const probes = [[1415, 'white-bull'], [1724, 'gall'], [1724, 'custer'], [end, 'gall'], [end, 'custer']];
  const coverage = { ghost: [], 'spotted-enemy': [], friendly: [], occluded: [], split: [], frames: [] };

  await g.step('G3', async () => {
    for (const [tick, leader] of probes) {
      await s.change('belief', leader);
      await s.seek(tick);
      const side = s.map.side;
      const picture = s.state.believedPictures[side] ?? {};
      coverage.frames.push({ tick, leader, panes: s.map.panes,
        lastKnown: Object.values(picture).filter(c => c.status === 'lastKnown').length,
        spotted: Object.values(picture).filter(c => c.status === 'spotted').length });
      const friendlyOrders = [];
      for (const kind of ['ghost', 'spotted-enemy', 'friendly']) {
        let covered = 0;
        for (const target of s.map.targets.filter(t => t.perspective === kind && t.inside)) {
          if (covered >= 4) break;
          if (!(await s.locate(target)).clear) continue;
          const hit = await s.probe(target);
          if (!hit.matched) {
            coverage.occluded.push({ tick, leader, kind, id: target.id, predicted: hit.predicted });
            continue;
          }
          covered++;
          const unit = s.state.units.find(u => u.id === target.id);
          const row = { tick, leader, id: target.id, fields: hit.tip.fields };
          if (kind === 'friendly') {
            row.derivedOrder = expectedOrder(s.scenario, unit);
            friendlyOrders.push(row);
          }
          coverage[kind].push(row);
        }
      }
      // A friendly unit keeps its live Order: compare with Reality at the same tick.
      if (friendlyOrders.length) {
        await s.change('reality', leader);
        for (const row of friendlyOrders) {
          const target = s.map.targets.find(t => t.id === row.id && t.inside);
          if (!target || !(await s.locate(target)).clear) {
            row.reality = 'unreachable';
            assert.equal(row.fields.Order, row.derivedOrder, row.id + ' friendly Order (derived fallback)');
            continue;
          }
          const hit = await s.probe(target);
          if (!hit.matched) {
            row.reality = 'occluded';
            assert.equal(row.fields.Order, row.derivedOrder, row.id + ' friendly Order (derived fallback)');
            continue;
          }
          row.reality = hit.tip.fields.Order;
          assert.equal(row.fields.Order, row.reality, row.id + ' friendly Belief Order differs from Reality');
        }
      }
      // Exercise one ghost in the Split Belief pane too.
      const ghostRow = coverage.ghost.find(r => r.tick === tick && r.leader === leader);
      if (ghostRow && !coverage.split.length) {
        await s.change('split', leader);
        const target = s.map.targets.find(t => t.id === ghostRow.id && t.view === 'belief' && t.inside);
        if (target && (await s.locate(target)).clear) {
          const hit = await s.probe(target, { keep: true });
          if (hit.matched) {
            await s.shot('ghost-split-' + tick + '-' + leader);
            coverage.split.push({ tick, leader, id: target.id, fields: hit.tip.fields });
          }
          await s.clear();
        }
      }
      if (coverage.ghost.some(r => r.tick === tick && r.leader === leader)) {
        await s.change('belief', leader);
        const target = s.map.targets.find(t => t.perspective === 'ghost' && t.inside &&
          coverage.ghost.some(r => r.id === t.id && r.tick === tick && r.leader === leader));
        if (target && (await s.locate(target)).clear) {
          const hit = await s.probe(target, { keep: true });
          if (hit.matched) await s.shot('ghost-belief-' + tick + '-' + leader);
          await s.clear();
        }
      }
    }
    assert(coverage.friendly.length, 'No friendly Belief tooltip was exercised');
    const missing = ['ghost', 'spotted-enemy'].filter(kind => !coverage[kind].length);
    if (missing.length) {
      return { unavailable: true, reason: 'no reachable Belief ' + missing.join(', ') + ' tooltip at the probe ticks',
        probes, coverage };
    }
    return { probes, coverage };
  });

  await g.step('G2', async () => {
    const issues = [...s.issuesOf('ghost')];
    assert.deepEqual(issues, [], 'Ghost marker treatment');
    if (!s.ghostsChecked) return { unavailable: true, reason: 'no Belief ghost painted on this page', frames: s.frames };
    return { ghostsChecked: s.ghostsChecked, frames: s.frames };
  });
}

// ---------------------------------------------------------------- L1-L5
async function labels(s, g) {
  await g.setup(() => s.start({ tick: 0, leader: 'custer', mode: 'reality' }));
  const sweep = [];

  const measure = async name => {
    const landmarkNames = new Set(s.scenario.landmarks.map(l => l.name.toUpperCase()));
    const { width, height, texts } = s.frame;
    const chrome = await s.canvas.evaluate(readChrome);
    const landmarks = texts.filter(t => landmarkNames.has(t.text));
    const paneLabels = texts.filter(t => t.text === 'REALITY' || t.text === 'BELIEF');
    const labelsAll = [...landmarks, ...paneLabels];
    const labelLabel = [];
    for (let i = 0; i < labelsAll.length; i++) {
      for (let j = i + 1; j < labelsAll.length; j++) {
        if (intersects(labelsAll[i].rect, labelsAll[j].rect)) labelLabel.push([labelsAll[i].text, labelsAll[j].text]);
      }
    }
    const boxes = s.map.targets.filter(t => t.inside).map(t => ({ id: t.id, view: t.view, ...markerBox(t) }));
    const labelMarker = [];
    const labelChrome = [];
    const encounterOverlap = [];
    for (const label of landmarks) {
      for (const box of boxes) if (intersects(label.rect, box)) labelMarker.push([label.text, box.id, box.view]);
      for (const rect of chrome) if (intersects(label.rect, rect)) labelChrome.push([label.text, rect.sel]);
      for (const e of s.map.encounters.filter(e => e.inPane)) {
        if (intersects(label.rect, { left: e.x - 5, top: e.y - 5, right: e.x + 5, bottom: e.y + 5 })) {
          encounterOverlap.push([label.text, e.id]);
        }
      }
    }
    const outside = landmarks.filter(({ rect }) => rect.left < 0 || rect.top < 0 || rect.right > width ||
      rect.bottom > height).map(l => l.text);
    // L5: the DOM title stays clear of the panel, its tab, the rail and its tab, and the Split pane labels.
    const layout = await s.layout();
    const titleOverlaps = [];
    const paneClient = paneLabels.map(t => ({ sel: t.text, left: t.rect.left + layout.canvas.x,
      right: t.rect.right + layout.canvas.x, top: t.rect.top + layout.canvas.y, bottom: t.rect.bottom + layout.canvas.y }));
    if (layout.title) {
      for (const [sel, rect] of [['.parameters-panel', layout.panel], ['.parameters-tab', layout.tab],
        ['.left-rail', layout.rail], ['.rail-tab', layout.railTab], ...paneClient.map(r => [r.sel, r])]) {
        if (rect && intersects(layout.title, rect)) titleOverlaps.push(sel);
      }
    }
    const entry = {
      name, tick: s.tick, mode: s.mode, seq: s.frame.seq,
      parameters: layout.expanded, rail: Boolean(layout.rail),
      labels: landmarks.map(({ text, x, y, align, font, rect }) => ({ text, x, y, align, font, rect })),
      paneLabels: paneLabels.map(({ text, rect }) => ({ text, rect })),
      labelLabel, labelMarker, labelChrome, outside, encounterOverlap,
      title: layout.title, titleName: layout.titleName, titleClock: layout.titleClock, titleOverlaps,
    };
    sweep.push(entry);
    await s.shot('labels-' + name);
    return entry;
  };

  await g.step('L1', async () => {
    const entry = await measure('tick0-reality');
    assert(entry.labels.some(l => l.text === 'CALHOUN HILL'), 'CALHOUN HILL not drawn at tick 0 Custer Reality');
    return { labels: entry.labels.map(l => l.text) };
  });

  // Visit every chrome state once, then judge L2/L3/L5 on the recorded sweep.
  const repaints = {};
  await g.step('L-sweep', async () => {
    repaints.collapse = (await s.toggleParameters('click', false)).repainted;
    await measure('tick0-reality-collapsed');
    repaints.railClosed = await s.toggleRail(false);
    await measure('tick0-reality-collapsed-rail-closed');
    repaints.expand = (await s.toggleParameters('click', true)).repainted;
    await measure('tick0-reality-rail-closed');
    repaints.railOpen = await s.toggleRail(true);
    await s.change('split', 'custer');
    await measure('tick0-split');
    repaints.splitCollapse = (await s.toggleParameters('click', false)).repainted;
    await measure('tick0-split-collapsed');
    repaints.splitExpand = (await s.toggleParameters('click', true)).repainted;
    await s.seek(1724);
    await measure('tick1724-split');
    await s.change('reality', 'custer');
    await measure('tick1724-reality');
    return { repaints, states: sweep.map(e => e.name) };
  });

  await g.step('L2', async note => {
    note.sweep = sweep;
    const bad = sweep.filter(e => e.labelLabel.length || e.labelMarker.length || e.labelChrome.length);
    assert.deepEqual(bad.map(({ name, labelLabel, labelMarker, labelChrome }) =>
      ({ name, labelLabel, labelMarker, labelChrome })), [], 'Label intersections');
    for (const [name, repainted] of Object.entries(repaints)) assert(repainted, 'No repaint after chrome change ' + name);
    return { states: sweep.length, repaints,
      encounterOverlap: sweep.filter(e => e.encounterOverlap.length).map(e => ({ name: e.name, pairs: e.encounterOverlap })) };
  });

  await g.step('L3', async () => {
    const bad = sweep.filter(e => e.outside.length).map(e => ({ name: e.name, outside: e.outside }));
    assert.deepEqual(bad, [], 'Labels outside the canvas');
    return { states: sweep.length };
  });

  await g.step('L4', async () => {
    await s.seek(0);
    const landmarkNames = new Set(s.scenario.landmarks.map(l => l.name.toUpperCase()));
    const key = () => s.frame.texts.filter(t => landmarkNames.has(t.text))
      .map(({ text, x, y, align, font }) => ({ text, x, y, align, font }));
    const base = key();
    await s.resetView();
    const first = key();
    const firstSeq = s.frame.seq;
    await s.resetView();
    const second = key();
    assert(s.frame.seq > firstSeq, 'Reset view did not repaint');
    assert.deepEqual(second, first, 'Two identical repaints produced different labels');
    assert.deepEqual(first, base, 'Identical-input repaint changed labels');
    return { count: first.length, labels: first.map(l => l.text) };
  });

  await g.step('L5', async note => {
    note.titles = sweep.map(({ name, title, titleName, titleClock, titleOverlaps }) =>
      ({ name, title, titleName, titleClock, titleOverlaps }));
    const draws = await s.page.evaluate(() => window.qa.titleDraws);
    assert.deepEqual(draws, [], 'Canvas drew Little Bighorn');
    for (const entry of sweep) {
      assert(entry.title, entry.name + ': .map-title missing');
      assert.equal(entry.titleName, TITLE_NAME, entry.name);
      assert.equal(entry.titleClock, TITLE_CLOCK, entry.name);
      assert.deepEqual(entry.titleOverlaps, [], entry.name + ': title overlaps');
    }
    const covered = new Set(sweep.map(e => e.mode + '/' + e.parameters + '/' + e.rail));
    for (const state of ['reality/true/true', 'reality/false/true', 'reality/false/false', 'reality/true/false',
      'split/true/true', 'split/false/true']) {
      assert(covered.has(state), 'Title state not exercised: ' + state);
    }
    return { states: [...covered], titles: sweep.map(e => ({ name: e.name, title: e.title })) };
  });
}

// ---------------------------------------------------------------- C1-C6 and D141 scouts
async function collapse(s, g) {
  await g.setup(() => s.start({ tick: 1724, leader: 'custer', mode: 'reality' }));
  const { page, tooltip } = s;
  const initial = await s.layout();

  await g.step('C1', async () => {
    assert.equal(initial.tabPresent, true, '.parameters-tab missing');
    assert.equal(initial.expanded, 'true');
    assert.equal(initial.controls, 'parameters-panel');
    assert.equal(initial.panelHidden, false);
    assert(initial.panel, '#parameters-panel not visible');
    await s.shot('c1-default');
    return { tab: initial.tab, panel: initial.panel, label: initial.label };
  });

  await g.step('C2', async () => {
    const steps = [];
    for (const how of ['click', 'Enter', 'Space']) {
      const closed = await s.toggleParameters(how, false);
      steps.push(closed);
      assert.equal(closed.expanded, 'false', how);
      assert.equal(closed.panelHidden, true, how + ': aside not hidden');
      assert.equal(closed.panel, null, how + ': panel still visible');
      assert.equal(closed.panelPresent, true, how + ': #parameters-panel missing when collapsed');
      assert.equal(closed.panelDisplay, 'none', how + ': collapsed computed display');
      assert.equal(closed.label, 'Open parameters', how);
      assert.equal(closed.focused, true, how + ': focus left the tab');
      if (how === 'click') await s.shot('c2-collapsed');
      const open = await s.toggleParameters(how, true);
      steps.push(open);
      assert.equal(open.expanded, 'true', how);
      assert.equal(open.panelHidden, false, how);
      assert(open.panel, how + ': panel not visible after reopening');
      assert.equal(open.panelPresent, true, how + ': #parameters-panel missing when expanded');
      assert.notEqual(open.panelDisplay, 'none', how + ': expanded computed display');
      assert.equal(open.label, 'Collapse parameters', how);
      assert.equal(open.focused, true, how + ': focus left the tab');
    }
    return { steps: steps.map(({ how, expanded, label, focused, repainted, panelDisplay }) =>
      ({ how, expanded, label, focused, repainted, panelDisplay })) };
  });

  await g.step('C3', async () => {
    await s.toggleParameters('click', false);
    await s.resetView();
    const marker = await s.reachable(t => t.view === 'reality', ['co-f', 'co-i', 'co-e']);
    assert(marker, 'Expected a reachable marker');
    const W = s.frame.width;
    await s.clear();
    await s.pan(Math.round(W - 200 - marker.x), Math.round(s.frame.height / 2 - marker.y));
    const moved = s.map.targets.find(t => t.id === marker.id && t.view === 'reality' && t.inside);
    assert(moved && moved.x >= W - 404 && moved.x <= W - 14, 'Marker not in the W-404..W-14 strip: ' + moved?.x);
    const hit = await s.probe(moved, { keep: true });
    assert(hit.tip, 'Expected a tooltip in the collapsed strip');
    const layout = await s.layout();
    const railRight = layout.rail ? layout.rail.right : layout.canvas.x;
    assert(hit.tip.rect.left >= railRight && hit.tip.rect.right <= layout.canvas.x + layout.canvas.width,
      'Tooltip outside [railRight, W]: ' + JSON.stringify(hit.tip.rect));
    await s.shot('c3-collapsed-tooltip');
    await s.clear();
    return { id: moved.id, x: moved.x, tip: hit.tip.rect, railRight, predicted: hit.predicted };
  });

  await g.step('C4', async () => {
    const candidates = ['co-f', 'co-i', 'co-e'];
    // Split draws both panes from one shared projection, clipped at W/2. After
    // Reset view at tick 1724 the Custer units sit left of the divider, so their
    // Belief markers are clipped out of the right pane. Pan a unit to 0.75 W
    // (the middle of [W/2, W]) before looking for a Belief marker.
    const intoBelief = async W => {
      const existing = await s.reachable(t => t.view === 'belief', candidates);
      if (existing) return { marker: existing, panned: null };
      const sources = s.map.targets.filter(t => t.view === 'reality' && t.inside && candidates.includes(t.id))
        .sort((a, b) => candidates.indexOf(a.id) - candidates.indexOf(b.id));
      assert(sources.length, 'Expected a Reality source marker to pan into the Belief pane');
      const tried = [];
      for (const source of sources) {
        const dx = Math.round(W * 0.75 - source.x);
        await s.pan(dx, 0);
        await s.clear();
        const marker = await s.reachable(t => t.view === 'belief' && t.id === source.id);
        if (marker) return { marker, panned: { id: source.id, from: source.x, dx, to: marker.x, tried } };
        tried.push(source.id);
        await s.resetView();
      }
      return { marker: undefined, panned: { tried } };
    };
    const focus = async (view, expectedX) => {
      await s.resetView();
      const W = s.frame.width;
      let marker, panned = null;
      if (view === 'belief') ({ marker, panned } = await intoBelief(W));
      else marker = await s.reachable(t => t.view === view, candidates);
      assert(marker, 'Expected a reachable ' + view + ' marker' + (panned ? ' ' + JSON.stringify(panned) : ''));
      if (view === 'belief') {
        assert(marker.x >= W / 2 && marker.x < W, 'Belief marker outside [W/2, W): ' + marker.x);
      }
      await s.clear();
      const hits = await s.evalHitsAt({ x: marker.x, y: marker.y });
      assert(hits.marker, 'Expected a double-click marker target');
      const at = await s.point(marker);
      const before = await s.sequence();
      const scale = s.frame.terrain[2];
      await page.mouse.dblclick(at.x, at.y);
      await s.paint(before);
      assert(s.frame.terrain[2] / scale > 2, 'Expected a real double-click zoom');
      const focused = s.map.targets.find(t => t.id === hits.marker.id && t.view === view);
      assert(focused, 'Focused marker missing');
      assert(Math.abs(focused.x - expectedX) <= 1 && Math.abs(focused.y - s.frame.height / 2) <= 1,
        view + ' focus centre ' + focused.x + ',' + focused.y + ' expected ' + expectedX + ',' + s.frame.height / 2);
      await s.shot('c4-focus-' + view);
      return { id: focused.id, x: focused.x, y: focused.y, expectedX, panned };
    };
    // Always leave C4 in Reality at the reset view so C5 never inherits Split
    // or a panned projection. A cleanup error never masks the step's own error.
    let failed = false;
    try {
      const layout = await s.layout();
      assert.equal(layout.expanded, 'false', 'C4 requires collapsed parameters');
      const W = s.frame.width;
      const railRight = (layout.rail ? layout.rail.right : layout.canvas.x) - layout.canvas.x;
      const single = await focus('reality', (railRight + W) / 2);
      await s.change('split');
      const split = await focus('belief', (W / 2 + W) / 2);
      return { single, split, railRight };
    } catch (error) {
      failed = true;
      throw error;
    } finally {
      try {
        await s.resetView();
        if (s.mode !== 'reality') await s.change('reality');
      } catch (cleanup) {
        if (!failed) throw cleanup;
        console.error('C4 cleanup failed after a C4 failure:', cleanup?.message ?? cleanup);
      }
    }
  });

  let c5;
  await g.step('C5', async () => {
    if (s.mode !== 'reality') await s.change('reality');
    let layout = await s.layout();
    if (layout.expanded !== 'true') layout = await s.toggleParameters('Enter', true);
    await s.resetView();
    const panelLeft = layout.panel.left - layout.canvas.x;
    const marker = await s.reachable(t => t.view === 'reality', ['co-f', 'co-i', 'co-e']);
    assert(marker, 'Expected a reachable marker');
    await s.clear();
    await s.pan(Math.round(panelLeft - 30 - marker.x), Math.round(s.frame.height / 2 - marker.y));
    const moved = s.map.targets.find(t => t.id === marker.id && t.view === 'reality' && t.inside);
    assert(moved, 'Marker left the canvas');
    const touched = await s.touchTap(moved);
    const before = touched.tip;
    await s.shot('c5-touch-expanded');
    const closed = await s.toggleParameters('Enter', false);
    assert.equal(await tooltip.count(), 1, 'Touch tooltip dismissed by collapsing parameters');
    const after = await s.read();
    assert.equal(after.id ?? after.contact, before.id ?? before.contact, 'Tooltip identity changed');
    assert(after.rect.right <= closed.canvas.x + closed.canvas.width, 'Collapsed tooltip overflows the canvas');
    assert(Math.abs(after.rect.left - before.rect.left) > 1, 'Tooltip was not repositioned after collapse');
    await s.shot('c5-touch-collapsed');
    c5 = { before, after, marker: moved };
    return { id: moved.id, x: moved.x, panelLeft, before: before.rect, after: after.rect, repainted: closed.repainted };
  });

  await g.step('C6', async () => {
    assert(c5, 'C6 depends on C5');
    const open = await s.toggleParameters('Enter', true);
    assert.equal(await tooltip.count(), 1, 'Touch tooltip dismissed by re-expanding parameters');
    const tip = await s.read();
    assert(open.panel && open.panel.left === initial.panel.left && open.panel.width === initial.panel.width,
      'Panel left/width not restored: ' + JSON.stringify({ open: open.panel, initial: initial.panel }));
    assert(tip.rect.right <= open.panel.left, 'Tooltip crosses the restored panel');
    assert(Math.abs(tip.rect.left - c5.before.rect.left) <= 0.5 && Math.abs(tip.rect.top - c5.before.rect.top) <= 0.5,
      'Tooltip did not return to its expanded position');
    await s.shot('c6-touch-reexpanded');
    await s.clear();
    await s.resetView();
    return { panelLeft: open.panel.left - open.canvas.x, tip: tip.rect };
  });

  // D141: with parameters collapsed the Split scouts stay reachable without panning.
  await g.step('D141-scouts', async () => {
    await s.resetView();
    await s.seek(0);
    await s.seek(1);
    await s.change('split', 'bloody-knife');
    const scout = s.scenario.leaders.find(l => l.id === 'bloody-knife');
    const target = s.map.targets.find(t => t.id === scout.attachedToUnitId && t.view === 'belief');
    assert(target?.inside, 'Expected the scouts marker inside the Belief pane');
    const coveredExpanded = await s.canvas.evaluate((el, p) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(p.x + r.left, p.y + r.top);
      return hit === el ? null : hit?.closest('.parameters-panel, .parameters-tab') ? 'parameters' : hit?.className ?? 'other';
    }, target);
    const controlsBefore = await page.evaluate(inspectControls);
    await s.shot('d141-scouts-expanded');
    const terrain = s.frame.terrain;
    const closed = await s.toggleParameters('Enter', false);
    assert.deepEqual(s.frame.terrain, terrain, 'Collapsing parameters moved the map');
    const after = s.map.targets.find(t => t.id === target.id && t.view === 'belief');
    assert(after && samePoint(after, target), 'Scouts marker moved without panning');
    const at = await s.locate(after);
    assert(at.clear, 'Scouts marker covered with parameters collapsed');
    const halo = s.frame.rings.find(r => r.pane === 'belief' && r.r === 13.5);
    const png = PNG.sync.read(await s.shot('d141-scouts-collapsed'));
    let gold = 0;
    if (halo) {
      const cx = at.x - after.x + halo.x;
      const cy = at.y - after.y + halo.y;
      for (let j = Math.floor(cy) - 15; j <= cy + 15; j++) {
        for (let i = Math.floor(cx) - 15; i <= cx + 15; i++) {
          if (Math.abs(Math.hypot(i + 0.5 - cx, j + 0.5 - cy) - 13.5) > 1) continue;
          if (png.data.readUInt32BE(4 * (j * png.width + i)) === 0xffda69ff) gold++;
        }
      }
      assert(gold > 0, 'No visible gold halo at the scouts with parameters collapsed');
    }
    const reopened = await s.toggleParameters('Enter', true);
    const controlsAfter = await page.evaluate(inspectControls);
    assert.deepEqual(controlsAfter.hits.filter(h => !h.reachable), [], 'Unreachable controls after reopening');
    assert.equal(controlsAfter.hits.length, controlsBefore.hits.length, 'Control count changed after reopening');
    await s.shot('d141-scouts-reopened');
    return { id: target.id, coveredExpanded, halo: Boolean(halo), gold, repainted: [closed.repainted, reopened.repainted],
      controls: controlsAfter.hits.length, unreachableBefore: controlsBefore.hits.filter(h => !h.reachable).map(h => h.name) };
  });
}

// ---------------------------------------------------------------- Company L destruction captures
async function calhoun(s, g) {
  await g.setup(() => s.start({ tick: 0, leader: 'custer', mode: 'reality' }));
  await g.step('CALHOUN-capture', async () => {
    const index = await s.page.evaluate(() => window.qa.destroyed);
    assert(index, 'No event index in the ready payload');
    const event = index.events.find(e => e.unitId === 'co-l');
    const end = await s.maxTick();
    if (!event) {
      await s.seek(end);
      await s.shot('calhoun-no-co-l-destruction-end');
      return { unavailable: true, reason: 'no co-l unit-destroyed event in this browser run', index,
        coL: s.state.units.find(u => u.id === 'co-l') };
    }
    const ticks = [...new Set([-2, -1, 0, 1, 2].map(d => Math.max(0, Math.min(end, event.tick + d))))];
    await s.seek(ticks[0]);
    // Centre Company L in the open corridor and zoom in once, then keep the view fixed.
    const layout = await s.layout();
    const railRight = (layout.rail ? layout.rail.right : layout.canvas.x) - layout.canvas.x;
    const panelLeft = (layout.panel ? layout.panel.left : layout.canvas.x + layout.canvas.width) - layout.canvas.x;
    const company = s.map.targets.find(t => t.id === 'co-l' && t.view === 'reality');
    assert(company, 'co-l marker missing in Reality');
    const cx = Math.round((railRight + panelLeft) / 2);
    const cy = Math.round(s.frame.height / 2);
    await s.pan(Math.round(cx - company.x), Math.round(cy - company.y));
    const box = await s.canvas.boundingBox();
    await s.page.mouse.move(box.x + cx, box.y + cy);
    const before = await s.sequence();
    await s.page.mouse.wheel(0, -600);
    await s.paint(before);
    await s.clear();
    const frames = [];
    for (const tick of ticks) {
      await s.seek(tick);
      for (const mode of ['reality', 'belief', 'split']) {
        await s.change(mode, 'custer');
        const name = 'calhoun-' + tick + '-' + mode;
        await s.shot(name);
        const unit = s.state.units.find(u => u.id === 'co-l');
        frames.push({ name, tick, mode, endState: unit?.endState, strength: unit?.strength,
          markers: s.map.targets.filter(t => t.id === 'co-l').map(({ view, shape, x, y, inside }) => ({ view, shape, x, y, inside })) });
      }
      await s.change('reality', 'custer');
    }
    return { event, ticks, scale: s.frame.terrain[2], frames };
  });
}

// ---------------------------------------------------------------- narrow viewports
async function narrow(s, g) {
  await g.setup(() => s.start({ tick: 1724, leader: 'custer', mode: 'reality' }));
  await g.step('NARROW-' + s.page.viewportSize().width + 'x' + s.page.viewportSize().height, async note => {
    const measure = layout => {
      const { viewport, tab, rail, railTab, title, panel } = layout;
      return {
        expanded: layout.expanded, tab, reachable: layout.tabReachable,
        clipped: !tab || tab.left < 0 || tab.top < 0 || tab.right > viewport.width || tab.bottom > viewport.height,
        railOverlap: tab && rail ? overlapArea(tab, rail) : 0,
        railTabOverlap: tab && railTab ? overlapArea(tab, railTab) : 0,
        titlePanelOverlap: title && panel ? overlapArea(title, panel) : 0,
        viewport, rail, railTab, title, panel,
      };
    };
    const expanded = note.expanded = measure(await s.layout());
    await s.shot('narrow-expanded');
    const closed = await s.toggleParameters('Enter', false);
    const collapsed = note.collapsed = measure(closed);
    await s.shot('narrow-collapsed');
    await s.toggleParameters('Enter', true);
    const states = { expanded, collapsed };
    for (const [name, m] of Object.entries(states)) {
      assert(m.tab, name + ': .parameters-tab not visible');
      assert(m.reachable, name + ': .parameters-tab not hit-testable via elementFromPoint');
      assert(!m.clipped, name + ': tab clipped by the viewport ' + JSON.stringify(m.tab));
      assert.equal(m.railOverlap, 0, name + ': tab overlaps .left-rail');
      assert.equal(m.railTabOverlap, 0, name + ': tab overlaps .rail-tab');
    }
    return states;
  });
}

async function runGroup(browser, width, height, group, ids, body) {
  const record = { width, height, group, steps: {}, errors: [], images: [] };
  results.push(record);
  const label = width + 'x' + height + ' ' + group;
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: true });
  const s = createSession(page, record);
  s.issuesOf = kind => record.issues[kind];
  const g = {
    async setup(fn) {
      try {
        return await fn();
      } catch (error) {
        record.steps.setup = { status: 'FAIL', error: error.stack };
        console.error('FAIL setup', label, error.message);
        throw error;
      }
    },
    async step(id, fn) {
      // Steps may stash measurements in note before asserting, so a FAIL keeps them.
      const note = {};
      try {
        const evidence = (await fn(note)) ?? note;
        const status = evidence?.unavailable ? 'UNAVAILABLE' : 'PASS';
        record.steps[id] = { status, evidence };
        console.log(status, id, label, evidence?.unavailable ? evidence.reason : '');
      } catch (error) {
        record.steps[id] = { status: 'FAIL', error: error.stack, evidence: note };
        console.error('FAIL', id, label, error.message);
        await page.screenshot({ path: join(temp, width + 'x' + height + '-' + group + '-' + id + '-failure.png') })
          .catch(() => {});
        await s.clear().catch(() => {});
      }
    },
  };
  try {
    await body(s, g);
  } catch (error) {
    record.failure = error.stack;
  } finally {
    record.titleDraws = await page.evaluate(() => window.qa?.titleDraws ?? []).catch(() => null);
    record.frames = s.frames;
    record.ghostsChecked = s.ghostsChecked;
    record.trace = await page.evaluate(() => {
      const { requests, replies, errors } = window.qa;
      return { requests, replies, errors };
    }).catch(() => null);
    await page.close();
  }
  for (const id of ids) if (!record.steps[id]) record.steps[id] = { status: 'NOT-RUN' };
  const issueCount = Object.values(record.issues ?? {}).reduce((n, list) => n + list.length, 0);
  record.steps['MAP-INVARIANTS'] = issueCount
    ? { status: 'FAIL', issues: record.issues } : { status: 'PASS', frames: s.frames };
  record.steps['PAGE-ERRORS'] = record.errors.length ? { status: 'FAIL', errors: record.errors } : { status: 'PASS' };
  record.steps['NO-CANVAS-TITLE'] = record.titleDraws?.length === 0
    ? { status: 'PASS' } : { status: 'FAIL', draws: record.titleDraws };
  for (const id of ['MAP-INVARIANTS', 'PAGE-ERRORS', 'NO-CANVAS-TITLE']) {
    if (record.steps[id].status !== 'PASS') console.error('FAIL', id, label);
  }
}

let browser;
try {
  await access(join(out, 'index.html'));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  browser = await chromium.launch();
  for (const [width, height] of VIEWPORTS) {
    await runGroup(browser, width, height, 'white-bull', ['WB1', 'WB2', 'WB3', 'WB4', 'WB5', 'WB6', 'WB7'], whiteBull);
    await runGroup(browser, width, height, 'ghosts', ['G3', 'G2'], ghosts);
    await runGroup(browser, width, height, 'labels', ['L1', 'L-sweep', 'L2', 'L3', 'L4', 'L5'], labels);
    await runGroup(browser, width, height, 'collapse', ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'D141-scouts'], collapse);
    await runGroup(browser, width, height, 'calhoun', ['CALHOUN-capture'], calhoun);
  }
  for (const [width, height] of NARROW) {
    await runGroup(browser, width, height, 'narrow', ['NARROW-' + width + 'x' + height], narrow);
  }
} catch (error) {
  process.exitCode = 1;
  console.error('FAIL harness', error);
} finally {
  await browser?.close();
  server.close();
  const summary = results.flatMap(r => Object.entries(r.steps).map(([id, step]) =>
    ({ viewport: r.width + 'x' + r.height, group: r.group, id, status: step.status })));
  if (summary.some(row => row.status === 'FAIL' || row.status === 'NOT-RUN')) process.exitCode = 1;
  console.log('SUMMARY');
  for (const row of summary) console.log(row.status.padEnd(11), row.viewport.padEnd(9), row.group.padEnd(10), row.id);
  await writeFile(join(temp, 'results.json'), JSON.stringify({ summary, results }, null, 2) + '\n');
}
