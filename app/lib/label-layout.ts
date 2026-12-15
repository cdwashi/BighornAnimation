import type { ScreenPoint } from './map-interactions';

/**
 * D143 deterministic landmark label placement. Each label tries a fixed list
 * of candidate positions around its anchor and takes the first that stays
 * inside the clip and clear of every obstacle; otherwise it is omitted (the
 * anchor dot is still drawn by the caller).
 */

export interface LabelRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export type LabelAlign = 'left' | 'right' | 'center';

export interface LabelRequest {
  id: string;
  text: string;
  anchor: ScreenPoint;
  width: number;
  ascent: number;
  descent: number;
}

export interface PlacedLabel {
  id: string;
  text: string;
  /** Canvas fillText x for the given align. */
  x: number;
  /** Alphabetic baseline. */
  y: number;
  align: LabelAlign;
  candidate: string;
  /** Text box inflated by the layout padding. */
  rect: LabelRect;
}

/** Landmarks labelled on the map, in placement priority order. */
export const MAP_LABEL_LANDMARK_IDS = [
  'last-stand-hill',
  'calhoun-hill',
  'reno-hill',
  'weir-point',
  'ford-a',
  'ford-b',
  'timber',
  'village-s-end',
  'village-n-end',
  'foothills-1',
  'foothills-2',
  'foothills-3',
] as const;

export interface LabelCandidate {
  id: string;
  align: LabelAlign;
  x(anchor: ScreenPoint, width: number): number;
  baseline(anchor: ScreenPoint, ascent: number, descent: number): number;
}

export const LABEL_CANDIDATES: readonly LabelCandidate[] = [
  // 'ne' is the pre-D143 fixed offset, so uncontested labels do not move.
  { id: 'ne', align: 'left', x: (p) => p.x + 7, baseline: (p) => p.y - 7 },
  { id: 'se', align: 'left', x: (p) => p.x + 7, baseline: (p, a) => p.y + 7 + a },
  { id: 'nw', align: 'right', x: (p) => p.x - 7, baseline: (p) => p.y - 7 },
  { id: 'sw', align: 'right', x: (p) => p.x - 7, baseline: (p, a) => p.y + 7 + a },
  { id: 'e', align: 'left', x: (p) => p.x + 9, baseline: (p, a, d) => p.y + (a - d) / 2 },
  { id: 'w', align: 'right', x: (p) => p.x - 9, baseline: (p, a, d) => p.y + (a - d) / 2 },
  { id: 'n', align: 'center', x: (p) => p.x, baseline: (p, _a, d) => p.y - 9 - d },
  { id: 's', align: 'center', x: (p) => p.x, baseline: (p, a) => p.y + 9 + a },
];

/** Strict overlap: rects that only touch along an edge do not intersect. */
export function rectsIntersect(a: LabelRect, b: LabelRect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

/** Marker glyph plus the strength bar drawn below it. */
export function markerObstacle(p: ScreenPoint): LabelRect {
  return { left: p.x - 9, top: p.y - 9, right: p.x + 9, bottom: p.y + 12 };
}

function anchorDot(p: ScreenPoint): LabelRect {
  return { left: p.x - 2, top: p.y - 2, right: p.x + 2, bottom: p.y + 2 };
}

function contains(outer: LabelRect, inner: LabelRect): boolean {
  return inner.left >= outer.left && inner.top >= outer.top &&
    inner.right <= outer.right && inner.bottom <= outer.bottom;
}

function textRect(x: number, y: number, align: LabelAlign, request: LabelRequest, padding: number) {
  const left = align === 'left' ? x : align === 'right' ? x - request.width : x - request.width / 2;
  return {
    left: left - padding,
    top: y - request.ascent - padding,
    right: left + request.width + padding,
    bottom: y + request.descent + padding,
  };
}

/** Places requests in the given order (callers pass MAP_LABEL_LANDMARK_IDS order). */
export function layoutLabels(
  requests: readonly LabelRequest[],
  obstacles: readonly LabelRect[],
  clip: LabelRect,
  padding = 2,
): PlacedLabel[] {
  const placed: PlacedLabel[] = [];
  requests.forEach((request, index) => {
    const blocked = [
      ...obstacles,
      ...requests.filter((_, other) => other !== index).map(({ anchor }) => anchorDot(anchor)),
      ...placed.map(({ rect }) => rect),
    ];
    for (const candidate of LABEL_CANDIDATES) {
      const x = candidate.x(request.anchor, request.width);
      const y = candidate.baseline(request.anchor, request.ascent, request.descent);
      const rect = textRect(x, y, candidate.align, request, padding);
      if (!contains(clip, rect) || blocked.some((obstacle) => rectsIntersect(rect, obstacle))) {
        continue;
      }
      placed.push({
        id: request.id,
        text: request.text,
        x,
        y,
        align: candidate.align,
        candidate: candidate.id,
        rect,
      });
      return;
    }
  });
  return placed;
}
