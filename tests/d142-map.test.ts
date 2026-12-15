import { describe, expect, it } from 'vitest';

import {
  focusMarkerView,
  focusTargetPoint,
  framedOffsetX,
  isCurrentMapHit,
  isMarkerDoubleTap,
  mapHitsAt,
  mapTooltipPosition,
  viewportChanged,
  type HorizontalBounds,
} from '../app/lib/map-hit-priority.js';
import {
  fanOutMarkerProjections,
  focusMapView,
  panMapView,
  resetMapView,
  transformPoint,
  zoomMapView,
  type MapView,
  type MarkerProjection,
} from '../app/lib/map-interactions.js';

const marker = { unitId: 'co-f', glyph: 'square' as const, x: 723.36, y: 387.82 };
const contact = { engagementId: 'contact', x: 724, y: 388 };

describe('D142 map hit priority', () => {
  it('hovers the closest fanned glyph even over a contact, and preserves deliberate contact selection', () => {
    const neighbor = { ...marker, unitId: 'other', x: 716 };
    const other = { ...contact, engagementId: 'other', y: 380 };
    const hits = mapHitsAt(contact, [neighbor, marker], [other, contact]);
    expect(hits.hover).toBe(marker);
    expect(hits.press).toBe(contact);
    expect(hits.marker).toBe(marker);
    expect(mapHitsAt(neighbor, [marker, neighbor], [contact]).hover).toBe(neighbor);
  });

  it('breaks equal-distance ties in paint order', () => {
    const top = { ...marker, unitId: 'top' };
    expect(mapHitsAt(marker, [marker, top], []).hover).toBe(top);
  });

  it('prefers a square corner to the empty padding around a closer diamond', () => {
    const square = { ...marker, x: 5, y: 5 };
    const diamond = { ...marker, glyph: 'diamond' as const, x: 4, y: 4 };
    const point = { x: 0, y: 0 };
    expect(mapHitsAt(point, [square, diamond], [point]).hover).toBe(square);
  });

  it.each([
    { glyph: 'square', x: 5, y: 5 },
    { glyph: 'diamond', x: 6, y: 0 },
    { glyph: 'terminal', x: 3, y: 4 },
  ] as const)('distinguishes the $glyph edge from a nearby encounter', ({ glyph, x, y }) => {
    const target = { ...marker, glyph, x: 0, y: 0 };
    const dot = { ...contact, x, y };
    expect(mapHitsAt(dot, [target], [dot]).hover).toBe(target);
    expect(mapHitsAt({ x: x + 1, y }, [target], [dot]).hover).toBe(dot);
  });

  it('preserves the original hit padding in empty space', () => {
    const point = { x: 0, y: 0 };
    const target = { ...marker, x: 0, y: 12 };
    const dot = { ...contact, x: 11, y: 0 };
    expect(mapHitsAt(point, [target], []).press).toBe(target);
    expect(mapHitsAt(point, [], [dot]).hover).toBe(dot);
    expect(mapHitsAt({ x: -1, y: -1 }, [target], [dot]).hover).toBeUndefined();
  });

  it('never selects a Reality marker through the Belief pane or vice versa', () => {
    const reality = { ...marker, x: 639, hitBounds: { minimumX: 0, maximumX: 640 } };
    const belief = { ...marker, x: 645, hitBounds: { minimumX: 640, maximumX: 1280 } };
    const seam = { x: 640, y: marker.y };
    expect(mapHitsAt(seam, [reality, belief], []).hover).toBe(belief);
    expect(mapHitsAt(seam, [reality], []).marker).toBeUndefined();
    expect(mapHitsAt(reality, [belief], []).press).toBeUndefined();
  });
});

describe('D142 map framing', () => {
  it('clears the compact rail on reset without consuming more than the spare margin', () => {
    // 1280 × 800, tick 1724, seed 18760600. Pre-adjustment screen coordinates.
    const centered = (1280 - 29490 * 742 / 20850) / 2;
    const offset = framedOffsetX(centered, 279.956, 292);
    const i = { x: 288.825 + offset - centered, y: 141.511 };
    expect(transformPoint(i, resetMapView()).x - 6).toBeGreaterThan(292);
    expect(offset - centered).toBeCloseTo(28.044);
    expect(framedOffsetX(10, 200, 292)).toBe(20);
    expect(framedOffsetX(134, 343, 292)).toBe(134);
  });

  it('keeps preset focus centered and zoom anchored after manual panning', () => {
    const viewport = { width: 1280, height: 742 };
    const base = { x: framedOffsetX(115, 280, 292) + 150, y: 121 };
    const preset = focusMapView(base, viewport, 5);
    expect(transformPoint(base, preset)).toEqual({ x: 640, y: 371 });
    const pan = panMapView(preset, -37, 54);
    const anchor = transformPoint(base, pan);
    expect(anchor).toEqual({ x: 603, y: 425 });
    expect(transformPoint(base, zoomMapView(pan, 1.2, anchor))).toEqual(anchor);
  });
});

describe('D142 tooltip placement', () => {
  const viewport = { width: 1280, height: 742 };
  const card = { width: 244, height: 278.75 };

  it('flips left of a focused marker beside the parameters panel', () => {
    const position = mapTooltipPosition(marker, card, viewport, 292, 876);
    expect(position.left).toBeGreaterThan(292);
    expect(position.left + card.width).toBeLessThan(marker.x);
  });

  it.each([{ x: 295, y: 0 }, { x: 875, y: 740 }, { x: 1200, y: 735 }])(
    'keeps measured content within the map at ($x, $y)', (point) => {
      const { left, top } = mapTooltipPosition(point, card, viewport, 292, 876);
      expect(left).toBeGreaterThan(292);
      expect(left + card.width).toBeLessThan(876);
      expect(top).toBeGreaterThan(0);
      expect(top + card.height).toBeLessThan(viewport.height);
    },
  );

  it('uses vertical room when neither side fits between panels', () => {
    const point = { x: 440, y: 520 };
    const position = mapTooltipPosition(point, card, { ...viewport, width: 1000 }, 292, 596);
    expect(position.top + card.height).toBeLessThan(point.y);
    expect(position.left).toBeGreaterThan(292);
    expect(position.left + card.width).toBeLessThan(596);
  });
});

function renderPaneHits(
  bases: readonly MarkerProjection[],
  view: MapView,
  hitBounds?: HorizontalBounds,
  glyph: 'square' | 'diamond' = 'square',
) {
  const projected = bases.map(({ id, point }) => ({ id, point: transformPoint(point, view) }));
  return fanOutMarkerProjections(projected)
    .filter(({ displayPoint }) => !hitBounds ||
      (displayPoint.x >= hitBounds.minimumX && displayPoint.x < hitBounds.maximumX))
    .map(({ id, displayPoint }) => ({
      unitId: id,
      glyph,
      hitBounds,
      x: displayPoint.x,
      y: displayPoint.y,
    }));
}

const divideUnitIds = [
  'civilians-interpreters', 'co-a', 'co-b', 'co-c', 'co-d', 'co-e', 'co-f',
  'co-g', 'co-h', 'co-i', 'co-k', 'co-l', 'co-m', 'pack-train',
];

describe('D142 viewport resize invalidation', () => {
  it('detects only actual width or height changes so initial observations keep presets intact', () => {
    expect(viewportChanged(undefined, { width: 1600, height: 942 })).toBe(false);
    expect(viewportChanged({ width: 1600, height: 942 }, { width: 1600, height: 942 })).toBe(false);
    expect(viewportChanged({ width: 1600, height: 942 }, { width: 1280, height: 942 })).toBe(true);
    expect(viewportChanged({ width: 1600, height: 942 }, { width: 1600, height: 742 })).toBe(true);
    expect(viewportChanged({ width: 1600, height: 942 }, { width: 1280, height: 742 })).toBe(true);
  });

  it('invalidates a Gall Split tick 0 Reality F tap after a 1600 to 1280 resize', () => {
    const tapBeforeResize = {
      runId: 1,
      tick: 0,
      leaderId: 'gall',
      mode: 'split' as const,
      viewportRevision: 0,
      point: { x: 700, y: 486 },
    };
    const wide = { runId: 1, tick: 0, leaderId: 'gall', mode: 'split' as const, viewportRevision: 0 };
    const resized = { ...wide, viewportRevision: 1 };

    // At 1600px wide the seam is x=800 (x=700 is Reality); at 1280px wide the seam is x=640 (x=700 is Belief).
    expect(tapBeforeResize.point.x).toBeLessThan(1600 / 2);
    expect(tapBeforeResize.point.x).toBeGreaterThanOrEqual(1280 / 2);
    expect(isCurrentMapHit(tapBeforeResize, wide)).toBe(true);
    expect(isCurrentMapHit(tapBeforeResize, resized)).toBe(false);
    expect(isCurrentMapHit(tapBeforeResize, { ...wide, tick: 1 })).toBe(false);
    expect(isCurrentMapHit(tapBeforeResize, { ...wide, leaderId: 'custer' })).toBe(false);
    expect(isCurrentMapHit(tapBeforeResize, { ...wide, mode: 'belief' })).toBe(false);
    expect(isCurrentMapHit(tapBeforeResize, { ...wide, runId: 2 })).toBe(false);
  });
});

describe('D142 split focus and fan framing', () => {
  it.each([
    { name: '1600×942 rail open', viewport: { width: 1600, height: 942 }, railRight: 292, panelLeft: 1196, expectedX: 546 },
    { name: '1280×742 rail open', viewport: { width: 1280, height: 742 }, railRight: 292, panelLeft: 876, expectedX: 466 },
    { name: '1280×742 rail closed', viewport: { width: 1280, height: 742 }, railRight: 0, panelLeft: 876, expectedX: 320 },
  ])('keeps fanned tick-0 Reality F inside usable Reality pane and hittable at $name', ({
    viewport, railRight, panelLeft, expectedX,
  }) => {
    const seam = viewport.width / 2;
    const realityBounds = { minimumX: 0, maximumX: seam };
    const divideBase = { x: seam - 68, y: viewport.height / 2 };
    const paneBases = divideUnitIds.map((id) => ({ id, point: divideBase }));

    // Whole-canvas focusMapView places divideBase at the seam and fans co-f (+8.24px) into Belief, losing its hit.
    const wholeCanvasHits = renderPaneHits(paneBases, focusMapView(divideBase, viewport), realityBounds);
    expect(wholeCanvasHits.find(({ unitId }) => unitId === 'co-f')).toBeUndefined();

    // Pane-aware focus keeps co-f's fanned glyph centered in the usable Reality corridor and hittable.
    const focused = focusMarkerView(
      { id: 'co-f', base: divideBase, hitBounds: realityBounds },
      paneBases,
      { viewport, railRight, panelLeft },
    );
    const hits = renderPaneHits(paneBases, focused, realityBounds);
    const coF = hits.find(({ unitId }) => unitId === 'co-f');
    expect(coF).toBeDefined();
    expect(coF!.x).toBeCloseTo(expectedX, 6);
    expect(coF!.y).toBeCloseTo(viewport.height / 2, 6);
    expect(coF!.x - 6).toBeGreaterThan(railRight);
    expect(coF!.x + 6).toBeLessThan(seam);
    const picked = mapHitsAt({ x: coF!.x, y: coF!.y }, hits, []);
    expect(picked.hover?.unitId).toBe('co-f');
    expect(picked.press?.unitId).toBe('co-f');
    expect(picked.marker?.unitId).toBe('co-f');
  });

  it.each([
    { name: '1600×942', viewport: { width: 1600, height: 942 }, panelLeft: 1196, expectedX: 998 },
    { name: '1280×742', viewport: { width: 1280, height: 742 }, panelLeft: 876, expectedX: 758 },
  ])('keeps fanned Belief markers inside usable Belief pane clear of seam and panel at $name', ({
    viewport, panelLeft, expectedX,
  }) => {
    const seam = viewport.width / 2;
    const beliefBounds = { minimumX: seam, maximumX: viewport.width };
    const hunkpapaBase = { x: seam + 40, y: 310 };
    const paneBases = ['crow-king-band', 'gall-band', 'hunkpapa-pool'].map((id) => ({ id, point: hunkpapaBase }));
    const focused = focusMarkerView(
      { id: 'gall-band', base: hunkpapaBase, hitBounds: beliefBounds },
      paneBases,
      { viewport, railRight: 292, panelLeft },
    );
    const hits = renderPaneHits(paneBases, focused, beliefBounds, 'diamond');
    const gall = hits.find(({ unitId }) => unitId === 'gall-band');
    expect(gall).toBeDefined();
    expect(gall!.x).toBeCloseTo(expectedX, 6);
    expect(gall!.y).toBeCloseTo(viewport.height / 2, 6);
    expect(gall!.x - 6).toBeGreaterThan(seam);
    expect(gall!.x + 6).toBeLessThan(panelLeft);
    expect(mapHitsAt({ x: gall!.x, y: gall!.y }, hits, []).hover?.unitId).toBe('gall-band');
    // Reality side of the seam must never hit the focused Belief marker.
    expect(mapHitsAt({ x: seam - 1, y: gall!.y }, hits, []).marker).toBeUndefined();
  });

  it('compensates full 19px fan offsets in a narrow Split Belief corridor without hitting seam or panel', () => {
    const viewport = { width: 880, height: 700 };
    const seam = 440;
    const panelLeft = 476;
    const beliefBounds = { minimumX: seam, maximumX: viewport.width };
    const base = { x: 455, y: 300 };
    const paneBases = divideUnitIds.map((id) => ({ id, point: base }));

    // co-c fans ~+18.5px right, co-k fans ~-18.5px left; both would leave [440, 476] without fan compensation.
    for (const unitId of ['co-c', 'co-k']) {
      const focused = focusMarkerView(
        { id: unitId, base, hitBounds: beliefBounds },
        paneBases,
        { viewport, railRight: 292, panelLeft },
      );
      const hits = renderPaneHits(paneBases, focused, beliefBounds);
      const focusedHit = hits.find((hit) => hit.unitId === unitId);
      expect(focusedHit).toBeDefined();
      expect(focusedHit!.x).toBeCloseTo(458, 6);
      expect(focusedHit!.x - 5).toBeGreaterThan(seam);
      expect(focusedHit!.x + 5).toBeLessThan(panelLeft);
      expect(mapHitsAt({ x: focusedHit!.x, y: focusedHit!.y }, hits, []).marker?.unitId).toBe(unitId);
    }
  });

  it('handles clusters that separate on 3.5x zoom, single-pane corridors, and occluded fallback', () => {
    // Two markers 6px apart at 1x become 21px apart at 3.5x (no longer fanned).
    const viewport = { width: 1280, height: 742 };
    const realityBounds = { minimumX: 0, maximumX: 640 };
    const pairBases: MarkerProjection[] = [
      { id: 'co-a', point: { x: 400, y: 300 } },
      { id: 'co-b', point: { x: 406, y: 300 } },
    ];
    const separatedView = focusMarkerView(
      { id: 'co-a', base: pairBases[0].point, hitBounds: realityBounds },
      pairBases,
      { viewport, railRight: 292, panelLeft: 876 },
    );
    const separatedHits = renderPaneHits(pairBases, separatedView, realityBounds);
    expect(separatedHits.find(({ unitId }) => unitId === 'co-a')).toMatchObject({
      x: 466,
      y: 371,
    });

    // Single-pane mode centers inside the unobstructed [railRight, panelLeft] corridor.
    expect(focusTargetPoint({ viewport, railRight: 292, panelLeft: 876 })).toEqual({ x: 584, y: 371 });
    expect(focusTargetPoint({ viewport, railRight: 0, panelLeft: 1280 })).toEqual({ x: 640, y: 371 });

    // When panels overlap the entire pane, fallback stays strictly inside the originating pane.
    expect(focusTargetPoint({
      viewport: { width: 700, height: 700 },
      railRight: 250,
      panelLeft: 336,
      pane: { minimumX: 350, maximumX: 700 },
    })).toEqual({ x: 525, y: 350 });
  });

  it('preserves pan, anchored zoom, and reset after split-pane marker focus', () => {
    const viewport = { width: 1280, height: 742 };
    const realityBounds = { minimumX: 0, maximumX: 640 };
    const divideBase = { x: 571.26, y: 369.26 };
    const paneBases = divideUnitIds.map((id) => ({ id, point: divideBase }));
    const focused = focusMarkerView(
      { id: 'co-f', base: divideBase, hitBounds: realityBounds },
      paneBases,
      { viewport, railRight: 292, panelLeft: 876 },
    );
    const panned = panMapView(focused, -24, 31);
    const pannedF = renderPaneHits(paneBases, panned, realityBounds).find(({ unitId }) => unitId === 'co-f')!;
    expect(pannedF.x).toBeCloseTo(466 - 24, 6);
    expect(pannedF.y).toBeCloseTo(371 + 31, 6);

    const anchor = { x: pannedF.x, y: pannedF.y };
    const anchorBase = {
      x: (anchor.x - panned.translateX) / panned.scale,
      y: (anchor.y - panned.translateY) / panned.scale,
    };
    const zoomed = zoomMapView(panned, 1.4, anchor);
    expect(zoomed.scale).toBeCloseTo(4.9, 6);
    const zoomedAnchor = transformPoint(anchorBase, zoomed);
    expect(zoomedAnchor.x).toBeCloseTo(anchor.x, 6);
    expect(zoomedAnchor.y).toBeCloseTo(anchor.y, 6);
    expect(transformPoint(divideBase, resetMapView())).toEqual(divideBase);
  });

  it('guards touch double-tap focus by marker identity, originating pane, timing, distance, and resize revision', () => {
    const reality = { minimumX: 0, maximumX: 640 };
    const belief = { minimumX: 640, maximumX: 1280 };
    const first = {
      time: 1000,
      point: { x: 635, y: 386 },
      unitId: 'co-f',
      pane: reality,
      viewportRevision: 0,
    };
    expect(isMarkerDoubleTap(first, { ...first, time: 1200, point: { x: 638, y: 384 } })).toBe(true);
    expect(isMarkerDoubleTap(first, { ...first, time: 1200, pane: belief, point: { x: 641, y: 386 } })).toBe(false);
    expect(isMarkerDoubleTap(first, { ...first, time: 1200, unitId: 'co-e' })).toBe(false);
    expect(isMarkerDoubleTap(first, { ...first, time: 1200, viewportRevision: 1 })).toBe(false);
    expect(isMarkerDoubleTap(first, { ...first, time: 1350 })).toBe(false);
    expect(isMarkerDoubleTap(first, { ...first, time: 1200, point: { x: 635, y: 410 } })).toBe(false);
    expect(isMarkerDoubleTap(undefined, first)).toBe(false);
  });
});
