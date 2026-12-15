import {
  fanOutMarkerProjections,
  type MapView,
  type MarkerProjection,
  type ScreenPoint,
} from './map-interactions';

interface Size { width: number; height: number }

export interface HorizontalBounds {
  minimumX: number;
  maximumX: number;
}

export interface HitContext {
  runId?: number;
  tick?: number;
  leaderId: string;
  mode: 'reality' | 'belief' | 'split';
  viewportRevision: number;
}

export interface FocusTargetArea {
  viewport: Size;
  railRight: number;
  panelLeft: number;
  pane?: HorizontalBounds;
}

export interface TapRecord {
  time: number;
  point: ScreenPoint;
  unitId: string;
  pane?: HorizontalBounds;
  viewportRevision: number;
}

export interface MarkerTarget extends ScreenPoint {
  glyph: 'square' | 'diamond' | 'terminal';
  hitBounds?: HorizontalBounds;
}

export function isCurrentMapHit(hit: HitContext, current: HitContext): boolean {
  return hit.runId === current.runId &&
    hit.tick === current.tick &&
    hit.leaderId === current.leaderId &&
    hit.mode === current.mode &&
    hit.viewportRevision === current.viewportRevision;
}

export function viewportChanged(previous: Size | undefined, next: Size): boolean {
  return previous !== undefined &&
    (previous.width !== next.width || previous.height !== next.height);
}

/** Center of the unobstructed part of the marker's originating pane. */
export function focusTargetPoint({
  viewport,
  railRight,
  panelLeft,
  pane,
}: FocusTargetArea): ScreenPoint {
  const minimumX = pane ? Math.max(0, Math.min(viewport.width, pane.minimumX)) : 0;
  const maximumX = pane
    ? Math.max(minimumX, Math.min(viewport.width, pane.maximumX))
    : viewport.width;
  const usableMinX = Math.max(minimumX, Math.min(viewport.width, railRight));
  const usableMaxX = Math.min(maximumX, Math.max(0, panelLeft));
  const x = usableMaxX - usableMinX > 1
    ? (usableMinX + usableMaxX) / 2
    : (minimumX + maximumX) / 2;
  return { x, y: viewport.height / 2 };
}

/**
 * Focus a marker so its post-zoom glyph (including any co-located fan offset)
 * lands inside the usable portion of its originating pane.
 */
export function focusMarkerView(
  marker: { id: string; base: ScreenPoint; hitBounds?: HorizontalBounds },
  paneBases: readonly MarkerProjection[],
  area: Omit<FocusTargetArea, 'pane'>,
  scale = 3.5,
): MapView {
  const target = focusTargetPoint({ ...area, pane: marker.hitBounds });
  const scaled = paneBases.map(({ id, point }) => ({
    id,
    point: { x: point.x * scale, y: point.y * scale },
  }));
  const display = fanOutMarkerProjections(scaled)
    .find(({ id }) => id === marker.id)?.displayPoint ?? {
      x: marker.base.x * scale,
      y: marker.base.y * scale,
    };
  return {
    scale,
    translateX: target.x - display.x,
    translateY: target.y - display.y,
  };
}

export function isMarkerDoubleTap(
  previous: TapRecord | undefined,
  next: TapRecord,
  maxIntervalMs = 350,
  maxDistance = 24,
): boolean {
  return previous !== undefined &&
    next.time - previous.time >= 0 &&
    next.time - previous.time < maxIntervalMs &&
    Math.hypot(next.point.x - previous.point.x, next.point.y - previous.point.y) < maxDistance &&
    previous.unitId === next.unitId &&
    previous.viewportRevision === next.viewportRevision &&
    previous.pane?.minimumX === next.pane?.minimumX &&
    previous.pane?.maximumX === next.pane?.maximumX;
}

function nearest<T extends ScreenPoint>(point: ScreenPoint, hits: readonly T[], radius: number) {
  let closest: T | undefined;
  let distance = radius;
  for (const hit of hits) {
    const candidate = Math.hypot(hit.x - point.x, hit.y - point.y);
    // The last glyph painted is on top when centers coincide.
    if (candidate <= distance) {
      closest = hit;
      distance = candidate;
    }
  }
  return closest;
}

function onGlyph(point: ScreenPoint, marker: MarkerTarget) {
  const dx = Math.abs(point.x - marker.x);
  const dy = Math.abs(point.y - marker.y);
  switch (marker.glyph) {
    case 'square': return Math.max(dx, dy) <= 5;
    case 'diamond': return dx + dy <= 6;
    case 'terminal': return Math.hypot(dx, dy) <= 5;
  }
}

/** Only receive hits from the current run, tick and perspective. */
export function mapHitsAt<M extends MarkerTarget, E extends ScreenPoint>(
  point: ScreenPoint,
  markers: readonly M[],
  encounters: readonly E[],
) {
  // A hit radius must never reach across the split into another perspective.
  const inPane = markers.filter(({ hitBounds }) => !hitBounds ||
    (point.x >= hitBounds.minimumX && point.x < hitBounds.maximumX));
  const glyph = nearest(point, inPane.filter((hit) => onGlyph(point, hit)), 12);
  const marker = glyph ?? nearest(point, inPane, 12);
  const encounter = nearest(point, encounters, 11);
  return {
    marker,
    encounter,
    hover: glyph ?? encounter ?? marker,
    press: encounter ?? marker,
  };
}

/** Allow room at the rail for the western landmark using only spare map margins. */
export function framedOffsetX(centeredOffset: number, landmarkX: number, railWidth: number) {
  const adjustment = Math.max(0, railWidth + 16 - landmarkX);
  return centeredOffset + Math.min(Math.max(0, centeredOffset), adjustment);
}

export function mapTooltipPosition(
  point: ScreenPoint,
  size: Size,
  viewport: Size,
  railRight: number,
  panelLeft: number,
) {
  const margin = 8;
  const gap = 14;
  const fitsBetween = panelLeft - railRight >= size.width + 2 * margin;
  const minLeft = (fitsBetween ? railRight : 0) + margin;
  const maxLeft = (fitsBetween ? panelLeft : viewport.width) - margin - size.width;
  let left = point.x + gap;
  let top = point.y - 18;
  if (left > maxLeft) {
    left = point.x - gap - size.width;
    if (left < minLeft) {
      // In a narrow corridor place the card above or below the target.
      left = point.x - size.width / 2;
      top = point.y + gap + size.height + margin <= viewport.height
        ? point.y + gap : point.y - gap - size.height;
    }
  }
  return {
    left: Math.max(minLeft, Math.min(left, maxLeft)),
    top: Math.max(margin, Math.min(top, viewport.height - size.height - margin)),
  };
}
