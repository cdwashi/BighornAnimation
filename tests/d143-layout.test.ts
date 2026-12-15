import proj4 from 'proj4';
import { describe, expect, it } from 'vitest';

import {
  LABEL_CANDIDATES,
  MAP_LABEL_LANDMARK_IDS,
  layoutLabels,
  markerObstacle,
  rectsIntersect,
  type LabelRect,
  type LabelRequest,
  type PlacedLabel,
} from '../app/lib/label-layout.js';
import { framedOffsetX, mapCorridor } from '../app/lib/map-hit-priority.js';
import scenarioData from '../data/scenarios/little-bighorn-1876/scenario.json';
import manifest from '../data/terrain/little-bighorn-1876/manifest.json';
import type { Scenario } from '../src/schema/scenario-schema.js';

const scenario = scenarioData as unknown as Scenario;
const CLIP: LabelRect = { left: 0, top: 0, right: 1280, bottom: 742 };

function request(id: string, x: number, y: number, width = 50, ascent = 8, descent = 2): LabelRequest {
  return { id, text: id.toUpperCase(), anchor: { x, y }, width, ascent, descent };
}

function expectValidLayout(placed: readonly PlacedLabel[], obstacles: readonly LabelRect[], clip: LabelRect) {
  placed.forEach((label, index) => {
    expect(label.rect.left).toBeGreaterThanOrEqual(clip.left);
    expect(label.rect.top).toBeGreaterThanOrEqual(clip.top);
    expect(label.rect.right).toBeLessThanOrEqual(clip.right);
    expect(label.rect.bottom).toBeLessThanOrEqual(clip.bottom);
    for (const obstacle of obstacles) expect(rectsIntersect(label.rect, obstacle)).toBe(false);
    for (const other of placed.slice(index + 1)) expect(rectsIntersect(label.rect, other.rect)).toBe(false);
  });
}

describe('D143 label geometry', () => {
  it('treats touching edges as clear and any overlap as a collision', () => {
    const box = { left: 0, top: 0, right: 10, bottom: 10 };
    expect(rectsIntersect(box, { left: 10, top: 0, right: 20, bottom: 10 })).toBe(false);
    expect(rectsIntersect(box, { left: 0, top: 10, right: 10, bottom: 20 })).toBe(false);
    expect(rectsIntersect(box, { left: -5, top: -5, right: 0, bottom: 0 })).toBe(false);
    expect(rectsIntersect(box, { left: 9.5, top: 9.5, right: 20, bottom: 20 })).toBe(true);
    expect(rectsIntersect(box, { left: 2, top: 2, right: 3, bottom: 3 })).toBe(true);
    expect(rectsIntersect({ left: 2, top: 2, right: 3, bottom: 3 }, box)).toBe(true);
  });

  it('covers a marker glyph and its strength bar', () => {
    expect(markerObstacle({ x: 100, y: 50 })).toEqual({ left: 91, top: 41, right: 109, bottom: 62 });
  });

  it('tries the eight fixed candidates in order', () => {
    const p = { x: 100, y: 100 };
    const placements = LABEL_CANDIDATES.map((candidate) => ({
      id: candidate.id,
      align: candidate.align,
      x: candidate.x(p, 50),
      y: candidate.baseline(p, 8, 2),
    }));
    expect(placements).toEqual([
      { id: 'ne', align: 'left', x: 107, y: 93 },
      { id: 'se', align: 'left', x: 107, y: 115 },
      { id: 'nw', align: 'right', x: 93, y: 93 },
      { id: 'sw', align: 'right', x: 93, y: 115 },
      { id: 'e', align: 'left', x: 109, y: 103 },
      { id: 'w', align: 'right', x: 91, y: 103 },
      { id: 'n', align: 'center', x: 100, y: 89 },
      { id: 's', align: 'center', x: 100, y: 117 },
    ]);
  });

  it('lists every map landmark in priority order, including Calhoun Hill', () => {
    expect(MAP_LABEL_LANDMARK_IDS).toEqual([
      'last-stand-hill', 'calhoun-hill', 'reno-hill', 'weir-point', 'ford-a', 'ford-b',
      'timber', 'village-s-end', 'village-n-end', 'foothills-1', 'foothills-2', 'foothills-3',
    ]);
    const known = new Set(scenario.terrain.landmarks.map(({ id }) => id));
    for (const id of MAP_LABEL_LANDMARK_IDS) expect(known.has(id)).toBe(true);
  });
});

describe('D143 label layout', () => {
  it('keeps an uncontested label at the pre-D143 north-east offset', () => {
    expect(layoutLabels([request('a', 100, 100)], [], CLIP)).toEqual([{
      id: 'a',
      text: 'A',
      x: 107,
      y: 93,
      align: 'left',
      candidate: 'ne',
      rect: { left: 105, top: 83, right: 159, bottom: 97 },
    }]);
    // Padding inflates the rect only.
    expect(layoutLabels([request('a', 100, 100)], [], CLIP, 0)[0].rect)
      .toEqual({ left: 107, top: 85, right: 157, bottom: 95 });
  });

  it('falls back around a marker obstacle', () => {
    const obstacle = markerObstacle({ x: 120, y: 90 });
    const [label] = layoutLabels([request('a', 100, 100)], [obstacle], CLIP);
    expect(label.candidate).toBe('se');
    expect(label).toMatchObject({ x: 107, y: 115, align: 'left' });
    expectValidLayout([label], [obstacle], CLIP);
  });

  it('falls back to the west around a chrome panel', () => {
    const panel = { left: 104, top: 0, right: 500, bottom: 742 };
    const [label] = layoutLabels([request('a', 100, 100)], [panel], CLIP);
    expect(label).toMatchObject({ candidate: 'nw', align: 'right', x: 93, y: 93 });
    expect(label.rect).toEqual({ left: 41, top: 83, right: 95, bottom: 97 });
  });

  it('uses centered candidates when both sides are blocked', () => {
    // A 1px label padded by 2 spans 97.5..102.5; touching edges are clear.
    const left = { left: 0, top: 0, right: 97, bottom: 742 };
    const right = { left: 103, top: 0, right: 1280, bottom: 742 };
    const narrow = request('a', 100, 100, 1);
    expect(layoutLabels([narrow], [left, right], CLIP)[0].candidate).toBe('n');
    const ceiling = { left: 97, top: 0, right: 103, bottom: 95 };
    expect(layoutLabels([narrow], [left, right, ceiling], CLIP)[0].candidate).toBe('s');
  });

  it('stays inside the clip bounds', () => {
    expect(layoutLabels([request('top', 100, 5)], [], CLIP)[0].candidate).toBe('se');
    expect(layoutLabels([request('right', 1250, 100)], [], CLIP)[0].candidate).toBe('nw');
    expect(layoutLabels([request('corner', 1250, 5)], [], CLIP)[0].candidate).toBe('sw');
    const placed = layoutLabels([request('top', 100, 5), request('right', 1250, 100)], [], CLIP);
    expectValidLayout(placed, [], CLIP);
  });

  it('omits a label with no clear candidate', () => {
    const everything = { left: -1, top: -1, right: 1281, bottom: 743 };
    expect(layoutLabels([request('a', 100, 100)], [everything], CLIP)).toEqual([]);
    expect(layoutLabels([request('a', 100, 100, 2000)], [], CLIP)).toEqual([]);
  });

  it('moves a later label off an earlier one', () => {
    const placed = layoutLabels([request('a', 100, 100), request('b', 100, 112)], [], CLIP);
    expect(placed.map(({ id, candidate }) => [id, candidate])).toEqual([['a', 'ne'], ['b', 'se']]);
    expectValidLayout(placed, [], CLIP);
  });

  it('keeps every label off the other anchors, even ones placed later', () => {
    const placed = layoutLabels([request('a', 100, 100), request('b', 120, 90)], [], CLIP);
    expect(placed.map(({ id, candidate }) => [id, candidate])).toEqual([['a', 'se'], ['b', 'ne']]);
    const dot = { left: 118, top: 88, right: 122, bottom: 92 };
    expect(rectsIntersect(placed[0].rect, dot)).toBe(false);
  });

  it('is deterministic and independent of input order once sorted by priority', () => {
    const ids = MAP_LABEL_LANDMARK_IDS;
    const requests = ids.map((id, index) => request(id, 300 + (index % 4) * 30, 200 + Math.floor(index / 4) * 18));
    const priority = (item: LabelRequest) => ids.indexOf(item.id as (typeof ids)[number]);
    const canonical = layoutLabels(requests, [], CLIP);
    expect(layoutLabels(requests, [], CLIP)).toEqual(canonical);
    expect(canonical.length).toBeGreaterThan(0);
    expectValidLayout(canonical, [], CLIP);
    const permutations = [
      [...requests].reverse(),
      [...requests.slice(5), ...requests.slice(0, 5)],
      requests.filter((_, index) => index % 2 === 1).concat(requests.filter((_, index) => index % 2 === 0)),
    ];
    for (const permutation of permutations) {
      const sorted = [...permutation].sort((left, right) => priority(left) - priority(right));
      expect(layoutLabels(sorted, [], CLIP)).toEqual(canonical);
    }
  });
});

describe('D143 landmark labels at the real base projection', () => {
  // Mirrors battle-map.tsx localPoint/mapFrame for a 1280x742 canvas with the 292px rail.
  // Text metrics are estimates (no canvas in vitest): Georgia caps at ~0.72em width,
  // 0.72em ascent and 0.2em descent; 11px for hills, 9px otherwise.
  function baseProjection() {
    const bounds = manifest.tiers.full.localBounds;
    const mapWidth = bounds.maxX - bounds.minX;
    const mapHeight = bounds.maxY - bounds.minY;
    const baseScale = Math.min(CLIP.right / mapWidth, CLIP.bottom / mapHeight);
    const centered = (CLIP.right - mapWidth * baseScale) / 2;
    const offsetY = (CLIP.bottom - mapHeight * baseScale) / 2;
    const local = (lat: number, lon: number) => {
      const [easting, northing] = proj4(manifest.crs.geographic, manifest.crs.projectedDefinition, [lon, lat]);
      return [easting - manifest.crs.localOrigin.easting, northing - manifest.crs.localOrigin.northing];
    };
    const hill = scenario.terrain.landmarks.find(({ id }) => id === 'last-stand-hill')!.position;
    const offsetX = framedOffsetX(centered, centered + (local(hill.lat, hill.lon)[0] - bounds.minX) * baseScale, 292);
    return (lat: number, lon: number) => {
      const [x, y] = local(lat, lon);
      return { x: offsetX + (x - bounds.minX) * baseScale, y: offsetY + (bounds.maxY - y) * baseScale };
    };
  }

  function landmarkRequests(ids: readonly string[]) {
    const project = baseProjection();
    return ids.map((id) => {
      const landmark = scenario.terrain.landmarks.find((item) => item.id === id)!;
      const size = id.includes('hill') ? 11 : 9;
      const text = landmark.name.toUpperCase();
      return {
        id,
        text,
        anchor: project(landmark.position.lat, landmark.position.lon),
        width: text.length * size * 0.72,
        ascent: size * 0.72,
        descent: size * 0.2,
      };
    });
  }

  const rail = { left: 0, top: 0, right: 292, bottom: 742 };
  const panel = { left: 876, top: 14, right: 1266, bottom: 728 };

  it('places Last Stand Hill and Calhoun Hill clear of each other and the chrome', () => {
    const requests = landmarkRequests(['last-stand-hill', 'calhoun-hill']);
    expect(requests[0].anchor.x).toBeCloseTo(308.0, 1);
    expect(requests[0].anchor.y).toBeCloseTo(122.84, 1);
    expect(requests[1].anchor.x).toBeCloseTo(333.65, 1);
    expect(requests[1].anchor.y).toBeCloseTo(147.76, 1);
    const placed = layoutLabels(requests, [rail, panel], CLIP);
    expect(placed.map(({ id, candidate }) => [id, candidate])).toEqual([
      ['last-stand-hill', 'ne'],
      ['calhoun-hill', 'ne'],
    ]);
    expect(placed[1].text).toBe('CALHOUN HILL');
    expectValidLayout(placed, [rail, panel], CLIP);
  });

  it('lays out every map landmark without overlaps, keeping both hills', () => {
    const requests = landmarkRequests(MAP_LABEL_LANDMARK_IDS);
    const placed = layoutLabels(requests, [rail, panel], CLIP);
    expectValidLayout(placed, [rail, panel], CLIP);
    // Pinned against the estimated metrics above; real canvas metrics may differ.
    // Deliberately omitted here: village-n-end (anchor under the 292px rail) and the long
    // foothills-2 / foothills-3 names (no clear candidate); their anchor dots are still drawn.
    expect(placed.map(({ id, candidate }) => [id, candidate])).toEqual([
      ['last-stand-hill', 'ne'],
      ['calhoun-hill', 'ne'],
      ['reno-hill', 'ne'],
      ['weir-point', 'ne'],
      ['ford-a', 'ne'],
      ['ford-b', 'ne'],
      ['timber', 'se'],
      ['village-s-end', 'se'],
      ['foothills-1', 'ne'],
    ]);
    const omitted = MAP_LABEL_LANDMARK_IDS.filter((id) => !placed.some((label) => label.id === id));
    expect(omitted).toEqual(['village-n-end', 'foothills-2', 'foothills-3']);
    // Every placed label is still drawn from its own anchor.
    for (const label of placed) {
      const anchor = requests.find(({ id }) => id === label.id)!.anchor;
      const candidate = LABEL_CANDIDATES.find(({ id }) => id === label.candidate)!;
      expect(label.x).toBe(candidate.x(anchor, 0));
    }
  });
});

describe('D143 map corridor', () => {
  const canvas = { left: 0, top: 0, right: 1280, bottom: 742, width: 1280, height: 742 };
  const rail = { left: 0, top: 0, right: 292, bottom: 742, width: 292, height: 742 };
  const panel = { left: 876, top: 14, right: 1266, bottom: 728, width: 390, height: 714 };
  const losses = { left: 600, top: 300, right: 862, bottom: 728, width: 262, height: 428 };
  const hidden = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };

  it('subtracts the rail and the expanded parameters panel', () => {
    expect(mapCorridor({ canvas, rail, panel })).toEqual({ railRight: 292, panelLeft: 876 });
  });

  it('opens to the canvas edge when the panel is collapsed', () => {
    expect(mapCorridor({ canvas, rail })).toEqual({ railRight: 292, panelLeft: 1280 });
    // A hidden panel reports a zero rect at left 0; it must not close the corridor.
    expect(mapCorridor({ canvas, rail, panel: hidden })).toEqual({ railRight: 292, panelLeft: 1280 });
    expect(mapCorridor({ canvas, rail, panel: { ...panel, height: 0 } }))
      .toEqual({ railRight: 292, panelLeft: 1280 });
  });

  it('stops at the losses panel whichever panel is nearer', () => {
    expect(mapCorridor({ canvas, rail, losses })).toEqual({ railRight: 292, panelLeft: 600 });
    expect(mapCorridor({ canvas, rail, panel, losses })).toEqual({ railRight: 292, panelLeft: 600 });
    expect(mapCorridor({ canvas, rail, panel, losses: { ...losses, left: 900 } }))
      .toEqual({ railRight: 292, panelLeft: 876 });
    expect(mapCorridor({ canvas, rail, panel: hidden, losses: hidden }))
      .toEqual({ railRight: 292, panelLeft: 1280 });
  });

  it('ignores a closed rail and measures from the canvas origin', () => {
    expect(mapCorridor({ canvas, rail: hidden, panel })).toEqual({ railRight: 0, panelLeft: 876 });
    const shifted = { ...canvas, left: 10, right: 1290 };
    expect(mapCorridor({
      canvas: shifted,
      rail: { ...rail, left: 10, right: 302 },
      panel: { ...panel, left: 886, right: 1276 },
    })).toEqual({ railRight: 292, panelLeft: 876 });
    expect(mapCorridor({ canvas: shifted, panel: hidden })).toEqual({ railRight: 0, panelLeft: 1280 });
  });
});
