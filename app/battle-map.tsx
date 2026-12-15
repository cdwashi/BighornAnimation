'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import proj4 from 'proj4';

import manifestData from '../data/terrain/little-bighorn-1876/manifest.json';
import type { Scenario } from '../src/schema/scenario-schema';
import type { SimEvent } from '../engine/src/events';
import type { SimState, UnitRuntime } from '../engine/src/state';
import { FORMATION_LEGEND, STATE_LEGEND } from './lib/legend-data';
import { observerHaloPoint } from './lib/pov-controls';
import {
  buildEncounterTooltip,
  buildScaleRuler,
  clusterFallMarkers,
  DEFAULT_FALL_MARKERS_ENABLED,
  nextFallMarkerVisibility,
  positionedLosses,
  recentReintegrations,
  unitMarkerTreatment,
  type EncounterTooltipContent,
  type ScaleRuler,
} from './lib/combat-ui';
import {
  buildUnitTooltip,
  fanOutMarkerProjections,
  focusMapView,
  panMapView,
  resetMapView,
  transformPoint,
  zoomMapView,
  type MapView,
  type MarkerProjection,
  type ScreenPoint,
} from './lib/map-interactions';
import {
  focusMarkerView,
  framedOffsetX,
  isCurrentMapHit,
  isMarkerDoubleTap,
  mapCorridor,
  mapHitsAt,
  mapTooltipPosition,
  viewportChanged,
  type HitContext,
  type HorizontalBounds,
  type MarkerTarget,
  type TapRecord,
} from './lib/map-hit-priority';
import {
  beliefMarkers,
  GHOST_MARKER,
  markerPerspective,
  perspectiveEncounters,
  perspectiveEvents,
  perspectivePanes,
  realityMarkers,
  redactUnitTooltip,
  type PerspectiveMarker,
  type PerspectivePane,
  type PerspectiveTooltipContent,
} from './lib/perspective-view';
import {
  layoutLabels,
  MAP_LABEL_LANDMARK_IDS,
  markerObstacle,
  type LabelRect,
  type LabelRequest,
} from './lib/label-layout';
import {
  blendedViewshedValue,
  viewshedLayerPlan,
  type ViewshedTransition,
} from './lib/viewshed-presentation';

const manifest = manifestData;
const fullBounds = manifest.tiers.full.localBounds;
const haloOutline = '#382e1d';
const haloColor = '#ffda69';

interface ContourFeature {
  properties: { indexContour: boolean };
  geometry: { coordinates: number[][][] };
}

interface BattleMapProps {
  runId?: number;
  scenario: Scenario;
  state?: SimState;
  events: readonly SimEvent[];
  leaderId: string;
  mode: 'reality' | 'belief' | 'split';
  viewshedEnabled: boolean;
  viewshed?: ViewshedTransition;
  railOpen: boolean;
  lossesOpen: boolean;
  parametersOpen: boolean;
}

interface MarkerHit extends MarkerTarget {
  runId?: number;
  tick: number;
  leaderId: string;
  mode: BattleMapProps['mode'];
  viewportRevision: number;
  unitId: string;
  base: ScreenPoint;
  paneBases: readonly MarkerProjection[];
  ghosted: boolean;
  clustered: boolean;
  tooltip: PerspectiveTooltipContent;
}

interface EncounterHit {
  runId?: number;
  tick: number;
  leaderId: string;
  mode: BattleMapProps['mode'];
  viewportRevision: number;
  engagementId: string;
  x: number;
  y: number;
  hitBounds?: HorizontalBounds;
  tooltip: EncounterTooltipContent;
}

type TooltipState = (MarkerHit | EncounterHit) & { point: ScreenPoint; pinned?: boolean };

/** UI chrome that covers the map; landmark labels stay clear of every visible one. */
const CHROME_SELECTORS = [
  '.left-rail', '.rail-tab', '.parameters-panel', '.parameters-tab', '.losses-panel',
  '.map-tools', '.map-title',
] as const;

function localPoint(lat: number, lon: number): [number, number] {
  const [easting, northing] = proj4(
    manifest.crs.geographic,
    manifest.crs.projectedDefinition,
    [lon, lat],
  );
  return [
    easting - manifest.crs.localOrigin.easting,
    northing - manifest.crs.localOrigin.northing,
  ];
}

// A fixed geographic reference keeps playback, pan and zoom independent of unit movement.
// Both terrain and the viewshed must start from exactly the same base projection.
function mapFrame(canvas: HTMLCanvasElement, scenario: Scenario) {
  const mapWidth = fullBounds.maxX - fullBounds.minX;
  const mapHeight = fullBounds.maxY - fullBounds.minY;
  const baseScale = Math.min(canvas.clientWidth / mapWidth, canvas.clientHeight / mapHeight);
  const centered = (canvas.clientWidth - mapWidth * baseScale) / 2;
  const offsetY = (canvas.clientHeight - mapHeight * baseScale) / 2;
  const hill = scenario.terrain.landmarks.find(({ id }) => id === 'last-stand-hill')?.position;
  const railWidth = parseFloat(getComputedStyle(canvas).getPropertyValue('--rail-width')) || 0;
  const offsetX = hill ? framedOffsetX(
    centered,
    centered + (localPoint(hill.lat, hill.lon)[0] - fullBounds.minX) * baseScale,
    railWidth,
  ) : centered;
  return { mapWidth, mapHeight, baseScale, offsetX, offsetY };
}

function formationGlyph(formation: UnitRuntime['formation']): string {
  switch (formation) {
    case 'COLUMN': return '▮';
    case 'LINE': return '—';
    case 'SKIRMISH': return '··';
    case 'DISPERSED': return '×';
    case 'CAMP': return '△';
  }
}

function distance(left: ScreenPoint, right: ScreenPoint): number {
  return Math.hypot(right.x - left.x, right.y - left.y);
}

/** Client rect of a shown element in the map's shell; hidden or zero-area elements are absent. */
function visibleRect(canvas: HTMLCanvasElement, selector: string): DOMRect | undefined {
  const scope: ParentNode = canvas.closest('.battle-shell') ?? document;
  const element = scope.querySelector(selector);
  if (!element || element.closest('[hidden]')) return undefined;
  const rect = element.getBoundingClientRect();
  return rect.width <= 0 || rect.height <= 0 ? undefined : rect;
}

/** Canvas-local corridor between the rail and whichever right-hand panels are shown. */
function canvasCorridor(canvas: HTMLCanvasElement) {
  const bounds = canvas.getBoundingClientRect();
  return {
    bounds,
    ...mapCorridor({
      canvas: bounds,
      rail: visibleRect(canvas, '.left-rail'),
      panel: visibleRect(canvas, '.parameters-panel'),
      losses: visibleRect(canvas, '.losses-panel.open'),
    }),
  };
}

/** Canvas-local rects of the visible UI chrome. */
function chromeObstacles(canvas: HTMLCanvasElement): LabelRect[] {
  const bounds = canvas.getBoundingClientRect();
  return CHROME_SELECTORS.flatMap((selector) => {
    const rect = visibleRect(canvas, selector);
    return rect ? [{
      left: rect.left - bounds.left,
      top: rect.top - bounds.top,
      right: rect.right - bounds.left,
      bottom: rect.bottom - bounds.top,
    }] : [];
  });
}

function positiveOr(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

export function BattleMap({
  runId, scenario, state, events, leaderId, mode, viewshedEnabled, viewshed,
  railOpen, lossesOpen, parametersOpen,
}: BattleMapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tooltipRef = useRef<HTMLElement>(null);
  const viewshedCanvasRef = useRef<HTMLCanvasElement>(null);
  const contoursRef = useRef<ContourFeature[]>([]);
  const imageRef = useRef<HTMLImageElement>();
  const markerHitsRef = useRef<MarkerHit[]>([]);
  const encounterHitsRef = useRef<EncounterHit[]>([]);
  const pointersRef = useRef(new Map<number, ScreenPoint>());
  const pointerMovedRef = useRef(false);
  const lastTapRef = useRef<TapRecord>();
  const mapPresetAppliedRef = useRef(false);
  const contactPresetAppliedRef = useRef(false);
  const [view, setView] = useState<MapView>(resetMapView());
  const [detail, setDetail] = useState<TooltipState>();
  const [legendOpen, setLegendOpen] = useState(false);
  const [fallMarkersEnabled, setFallMarkersEnabled] = useState(DEFAULT_FALL_MARKERS_ENABLED);
  const [scaleRuler, setScaleRuler] = useState<ScaleRuler>();
  const [viewportRevision, setViewportRevision] = useState(0);
  const [assetRevision, setAssetRevision] = useState(0);

  const currentHitContext: HitContext = {
    runId,
    tick: state?.tick,
    leaderId,
    mode,
    viewportRevision,
  };
  const isCurrentTooltip = (hit: HitContext) => isCurrentMapHit(hit, currentHitContext);
  if (detail && !isCurrentTooltip(detail)) setDetail(undefined);
  const tooltip = detail && 'unitId' in detail ? detail : undefined;
  const encounterTooltip = detail && 'engagementId' in detail ? detail : undefined;

  useLayoutEffect(() => {
    const card = tooltipRef.current;
    const canvas = canvasRef.current;
    if (!card || !canvas || !detail) return;
    const { bounds, railRight, panelLeft } = canvasCorridor(canvas);
    const { left, top } = mapTooltipPosition(
      detail.point, card.getBoundingClientRect(), bounds, railRight, panelLeft,
    );
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
    // Chrome toggles move the corridor: reposition an open tooltip rather than dismiss it.
  }, [detail, viewportRevision, railOpen, lossesOpen, parametersOpen]);

  useEffect(() => {
    const image = new Image();
    image.src = './terrain/hillshade-full.png';
    image.onload = () => { imageRef.current = image; setAssetRevision((revision) => revision + 1); };
    void fetch('./terrain/contours-core.geojson.gz')
      .then(async (response) => {
        if (!response.ok || !response.body) throw new Error('Contour fetch failed');
        const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
        return new Response(stream).json() as Promise<{ features: ContourFeature[] }>;
      })
      .then((geojson) => {
        contoursRef.current = geojson.features;
        setAssetRevision((revision) => revision + 1);
      });
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let size = { width: canvas.clientWidth, height: canvas.clientHeight };
    const observer = new ResizeObserver(() => {
      const next = { width: canvas.clientWidth, height: canvas.clientHeight };
      if (!viewportChanged(size, next)) return;
      size = next;
      lastTapRef.current = undefined;
      setDetail(undefined);
      setViewportRevision((revision) => revision + 1);
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;

    const ratio = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const { mapWidth, mapHeight, baseScale, offsetX, offsetY } = mapFrame(canvas, scenario);
    const nextScaleRuler = buildScaleRuler(
      baseScale * view.scale,
      manifest.tiers.full.resolutionMeters,
    );
    setScaleRuler((current) => current?.groundMeters === nextScaleRuler.groundMeters &&
      current.screenPixels === nextScaleRuler.screenPixels ? current : nextScaleRuler);
    const baseScreen = (x: number, y: number): ScreenPoint => ({
      x: offsetX + (x - fullBounds.minX) * baseScale,
      y: offsetY + (fullBounds.maxY - y) * baseScale,
    });
    if (!mapPresetAppliedRef.current && width > 0 && height > 0) {
      const parameters = new URLSearchParams(window.location.search);
      const focusX = Number(parameters.get('focusX'));
      const focusY = Number(parameters.get('focusY'));
      const focusZoom = Number(parameters.get('zoom'));
      if (parameters.has('focusX') && parameters.has('focusY') &&
        Number.isFinite(focusX) && Number.isFinite(focusY)) {
        mapPresetAppliedRef.current = true;
        setView(focusMapView(
          baseScreen(focusX, focusY),
          { width, height },
          Number.isFinite(focusZoom) ? Math.max(1, Math.min(8, focusZoom)) : 3.5,
        ));
      }
    }
    const screen = (x: number, y: number): ScreenPoint => transformPoint(baseScreen(x, y), view);

    context.fillStyle = '#d8d0bd';
    context.fillRect(0, 0, width, height);
    const mapOrigin = transformPoint({ x: offsetX, y: offsetY }, view);
    const displayMapWidth = mapWidth * baseScale * view.scale;
    const displayMapHeight = mapHeight * baseScale * view.scale;
    if (imageRef.current) {
      context.globalAlpha = 0.86;
      context.drawImage(imageRef.current, mapOrigin.x, mapOrigin.y, displayMapWidth, displayMapHeight);
      context.globalAlpha = 1;
      context.fillStyle = 'rgba(226,217,196,.19)';
      context.fillRect(mapOrigin.x, mapOrigin.y, displayMapWidth, displayMapHeight);
    }

    scenario.terrain.cover.forEach((cover) => {
      context.beginPath();
      cover.area.ring.forEach((point, index) => {
        const [x, y] = localPoint(point.lat, point.lon);
        const projected = screen(x, y);
        if (index === 0) context.moveTo(projected.x, projected.y);
        else context.lineTo(projected.x, projected.y);
      });
      context.closePath();
      context.fillStyle = cover.kind === 'TIMBER'
        ? 'rgba(68,79,53,.16)'
        : 'rgba(121,92,64,.10)';
      context.fill();
    });

    const river = scenario.terrain.rivers[0];
    const corrected = scenario.terrain.historicalCorrections.find(
      (correction) => correction.replaces === river?.id && 'points' in correction.geometry,
    );
    const riverPoints = corrected && 'points' in corrected.geometry
      ? corrected.geometry.points
      : river?.path.points ?? [];
    context.beginPath();
    riverPoints.forEach((point, index) => {
      const [x, y] = localPoint(point.lat, point.lon);
      const projected = screen(x, y);
      if (index === 0) context.moveTo(projected.x, projected.y);
      else context.lineTo(projected.x, projected.y);
    });
    context.strokeStyle = 'rgba(61,85,92,.76)';
    context.lineWidth = 1.6;
    context.stroke();
    river?.fords.forEach((ford) => {
      const [x, y] = localPoint(ford.position.lat, ford.position.lon);
      const projected = screen(x, y);
      context.strokeStyle = '#ece4d0';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(projected.x - 4, projected.y - 4);
      context.lineTo(projected.x + 4, projected.y + 4);
      context.stroke();
    });

    context.strokeStyle = 'rgba(78,65,48,.31)';
    for (const feature of contoursRef.current) {
      context.lineWidth = feature.properties.indexContour ? 1 : 0.45;
      context.globalAlpha = feature.properties.indexContour ? 0.74 : 0.46;
      context.beginPath();
      for (const line of feature.geometry.coordinates) {
        let started = false;
        line.forEach(([lon, lat], index) => {
          if (index % 2 !== 0 && index !== line.length - 1) return;
          const [x, y] = localPoint(lat, lon);
          const projected = screen(x, y);
          if (!started) {
            context.moveTo(projected.x, projected.y);
            started = true;
          } else context.lineTo(projected.x, projected.y);
        });
      }
      context.stroke();
    }
    context.globalAlpha = 1;

    markerHitsRef.current = [];
    encounterHitsRef.current = [];
    const selectedLeader = scenario.leaders.find((leader) => leader.id === leaderId);
    const beliefSideId = selectedLeader?.sideId;
    const entityPosition = (id: string) => state?.units.find((unit) => unit.id === id)?.position ??
      state?.couriers.find((courier) => courier.id === id)?.position;

    const drawFalls = (scopedEvents: readonly SimEvent[]) => {
      if (!fallMarkersEnabled || !state) return;
      const falls = clusterFallMarkers(
        positionedLosses(state, scopedEvents),
        (point) => screen(point.x, point.y),
        view.scale,
      );
      context.save();
      context.strokeStyle = 'rgba(60,54,45,.7)';
      context.fillStyle = 'rgba(238,231,214,.74)';
      context.lineWidth = 0.75;
      for (const fall of falls) {
        if (fall.x < -12 || fall.x > width + 12 || fall.y < -12 || fall.y > height + 12) continue;
        if (fall.weight === 1) {
          context.fillRect(fall.x - 1.1, fall.y - 2.2, 2.2, 4.4);
          context.strokeRect(fall.x - 1.1, fall.y - 2.2, 2.2, 4.4);
          context.beginPath();
          context.moveTo(fall.x - 1.5, fall.y + 2.7);
          context.lineTo(fall.x + 1.5, fall.y + 2.7);
          context.stroke();
        } else {
          const radius = Math.min(9, 2.2 + Math.sqrt(fall.weight) * 0.5);
          context.beginPath();
          context.arc(fall.x, fall.y, radius, 0, Math.PI * 2);
          context.fill();
          context.stroke();
          if (fall.weight >= 10) {
            context.globalAlpha = 0.58;
            context.beginPath();
            context.arc(fall.x, fall.y, radius + 2.2, 0, Math.PI * 2);
            context.stroke();
            context.globalAlpha = 1;
          }
          context.beginPath();
          context.moveTo(fall.x, fall.y - radius + 1);
          context.lineTo(fall.x, fall.y + radius - 1);
          context.stroke();
        }
      }
      context.restore();
    };

    const drawUnit = (
      marker: PerspectiveMarker,
      base: ScreenPoint,
      paneBases: readonly MarkerProjection[],
      displayPoint: ScreenPoint,
      clusterSize: number,
      hitBounds?: HorizontalBounds,
    ) => {
      if (!state) return;
      const { unit, ghosted, ghostLastSeenTick } = marker;
      const source = scenario.units[unit.unitIndex];
      const side = scenario.sides.find((item) => item.id === source.sideId);
      const projected = displayPoint;
      const treatment = unitMarkerTreatment(unit);
      const glyph: MarkerTarget['glyph'] = ghosted ? 'ghost'
        : treatment.terminal ? 'terminal' : source.sideId === 'us-7th-cavalry' ? 'square' : 'diamond';
      if (ghosted) {
        // A last-known position only: one neutral dashed ring, no live treatment at all.
        context.save();
        context.globalAlpha = GHOST_MARKER.alpha;
        context.strokeStyle = GHOST_MARKER.ink;
        context.lineWidth = GHOST_MARKER.lineWidth;
        context.setLineDash([...GHOST_MARKER.dash]);
        context.beginPath();
        context.arc(projected.x, projected.y, GHOST_MARKER.radius, 0, Math.PI * 2);
        context.stroke();
        context.restore();
      } else {
        context.save();
        context.globalAlpha = 0.94;
        context.strokeStyle = side?.color ?? '#222';
        context.fillStyle = side?.color ?? '#222';
        context.lineWidth = treatment.morale === 'ROUTED' ? 1.8 : 1.2;
        context.setLineDash(treatment.morale === 'SHAKEN' ? [2, 2] :
          treatment.morale === 'BROKEN' ? [4, 2] : []);
        const facingX = Math.cos(unit.facingRadians);
        const facingY = -Math.sin(unit.facingRadians);
        if (treatment.fleeing) {
          context.setLineDash([]);
          context.globalAlpha *= 0.7;
          for (let trail = 0; trail < 3; trail += 1) {
            const back = 9 + trail * 4;
            const lateral = (trail - 1) * 2.3;
            const x = projected.x - facingX * back - facingY * lateral;
            const y = projected.y - facingY * back + facingX * lateral;
            context.beginPath();
            context.moveTo(x, y);
            context.lineTo(x - facingX * (4 + trail), y - facingY * (4 + trail));
            context.stroke();
          }
          context.globalAlpha = 0.94;
          context.beginPath();
          context.moveTo(projected.x + facingX * 11, projected.y + facingY * 11);
          context.lineTo(projected.x + facingX * 5 - facingY * 3, projected.y + facingY * 5 + facingX * 3);
          context.lineTo(projected.x + facingX * 5 + facingY * 3, projected.y + facingY * 5 - facingX * 3);
          context.closePath();
          context.fill();
        }
        context.beginPath();
        if (glyph === 'terminal') {
          context.setLineDash([]);
          context.arc(projected.x, projected.y, 5, 0, Math.PI * 2);
          context.stroke();
          context.beginPath();
          context.moveTo(projected.x - 3.5, projected.y - 3.5);
          context.lineTo(projected.x + 3.5, projected.y + 3.5);
          context.moveTo(projected.x + 3.5, projected.y - 3.5);
          context.lineTo(projected.x - 3.5, projected.y + 3.5);
          context.stroke();
        } else if (glyph === 'square') {
          context.rect(projected.x - 5, projected.y - 5, 10, 10);
        } else {
          context.moveTo(projected.x, projected.y - 6);
          context.lineTo(projected.x + 6, projected.y);
          context.lineTo(projected.x, projected.y + 6);
          context.lineTo(projected.x - 6, projected.y);
          context.closePath();
        }
        if (!treatment.terminal) {
          context.fill();
          context.stroke();
          if (treatment.morale === 'BROKEN') {
            context.setLineDash([]);
            context.beginPath();
            context.arc(projected.x, projected.y, 8, -Math.PI * 0.8, Math.PI * 0.3);
            context.stroke();
          }
          context.fillStyle = '#f4eddc';
          context.font = 'bold 8px system-ui';
          context.textAlign = 'center';
          context.textBaseline = 'middle';
          context.fillText(formationGlyph(unit.formation), projected.x, projected.y - 0.5);
        }
        if (treatment.strengthBar) {
          context.setLineDash([]);
          context.fillStyle = 'rgba(28,25,21,.35)';
          context.fillRect(projected.x - 6, projected.y + 8, 12, 2);
          context.fillStyle = side?.color ?? '#222';
          context.fillRect(
            projected.x - 6,
            projected.y + 8,
            12 * unit.strengthAvailable / Math.max(1, unit.strengthTotal),
            2,
          );
        }
        context.restore();
      }
      if (hitBounds && (projected.x < hitBounds.minimumX || projected.x >= hitBounds.maximumX)) return;
      markerHitsRef.current.push({
        runId,
        tick: state.tick,
        leaderId,
        mode,
        viewportRevision,
        unitId: unit.id,
        glyph,
        hitBounds,
        paneBases,
        x: projected.x,
        y: projected.y,
        base,
        ghosted,
        clustered: clusterSize > 1,
        tooltip: redactUnitTooltip(
          buildUnitTooltip(scenario, state, unit, ghostLastSeenTick, marker.beliefSideId),
          markerPerspective(scenario, marker),
        ),
      });
    };

    const drawMarkers = (
      markers: readonly PerspectiveMarker[],
      hitBounds?: HorizontalBounds,
    ) => {
      const paneBases = markers.map((marker) => ({
        id: marker.unit.id,
        point: baseScreen(marker.x, marker.y),
      }));
      const baseById = new Map(paneBases.map((entry) => [entry.id, entry.point]));
      const projected = markers.map((marker) => ({
        id: marker.unit.id,
        point: screen(marker.x, marker.y),
      }));
      const layout = fanOutMarkerProjections(projected);
      const byId = new Map(markers.map((marker) => [marker.unit.id, marker]));
      context.save();
      context.strokeStyle = 'rgba(54,48,39,.42)';
      context.fillStyle = 'rgba(54,48,39,.48)';
      context.lineWidth = 0.7;
      for (const placement of layout) {
        if (placement.clusterSize < 2) continue;
        context.beginPath();
        context.moveTo(placement.point.x, placement.point.y);
        context.lineTo(placement.displayPoint.x, placement.displayPoint.y);
        context.stroke();
        context.beginPath();
        context.arc(placement.point.x, placement.point.y, 1.2, 0, Math.PI * 2);
        context.fill();
      }
      // Keep the ring under all marker glyphs and bars, inside this pane's clip.
      const halo = observerHaloPoint(selectedLeader, state?.leaders, byId, layout);
      if (halo) {
        context.beginPath();
        context.arc(halo.x, halo.y, 13.5, 0, Math.PI * 2);
        context.strokeStyle = haloOutline;
        context.lineWidth = 3.5;
        context.stroke();
        context.strokeStyle = haloColor;
        context.lineWidth = 1.75;
        context.stroke();
      }
      context.restore();
      for (const placement of layout) {
        const marker = byId.get(placement.id);
        if (!marker) continue;
        drawUnit(
          marker,
          baseById.get(placement.id) ?? baseScreen(marker.x, marker.y),
          paneBases,
          placement.displayPoint,
          placement.clusterSize,
          hitBounds,
        );
      }
    };

    const drawEncounters = (pane: PerspectivePane) => {
      if (!state) return;
      context.save();
      for (const { engagement, from, to } of perspectiveEncounters(scenario, state, pane.view, beliefSideId)) {
        const fromScreen = screen(from.x, from.y);
        const toScreen = screen(to.x, to.y);
        const midpoint = {
          x: (fromScreen.x + toScreen.x) / 2,
          y: (fromScreen.y + toScreen.y) / 2,
        };
        context.strokeStyle = engagement.state === 'PURSUIT'
          ? 'rgba(111,42,31,.75)'
          : 'rgba(48,43,35,.45)';
        context.lineWidth = engagement.state === 'PURSUIT' ? 1.4 : 0.75;
        context.setLineDash(engagement.state === 'FIREFIGHT' ? [2, 3] : []);
        context.beginPath();
        context.moveTo(fromScreen.x, fromScreen.y);
        context.lineTo(toScreen.x, toScreen.y);
        context.stroke();
        context.setLineDash([]);
        context.fillStyle = '#eee7d6';
        context.beginPath();
        context.arc(midpoint.x, midpoint.y, 3.3, 0, Math.PI * 2);
        context.fill();
        context.stroke();
        // As with markers, a dot is hittable only inside the pane it was drawn in.
        if (pane.bounds && (midpoint.x < pane.bounds.minimumX || midpoint.x >= pane.bounds.maximumX)) continue;
        encounterHitsRef.current.push({
          runId,
          tick: state.tick,
          leaderId,
          mode,
          viewportRevision,
          engagementId: engagement.id,
          ...midpoint,
          hitBounds: pane.bounds,
          tooltip: buildEncounterTooltip(scenario, engagement),
        });
      }
      context.restore();
    };

    const drawReintegrations = (scopedEvents: readonly SimEvent[]) => {
      if (!state) return;
      context.save();
      context.strokeStyle = 'rgba(42,67,55,.72)';
      context.lineWidth = 0.75;
      context.setLineDash([2, 2]);
      for (const event of recentReintegrations(scopedEvents, state.tick)) {
        const protector = event.targetUnitId ? entityPosition(event.targetUnitId) : undefined;
        if (!protector) continue;
        const point = screen(protector.x, protector.y);
        const age = state.tick - event.tick;
        for (const ring of [0, 1]) {
          context.beginPath();
          context.arc(point.x, point.y, 9 + age * 0.7 + ring * 5, 0, Math.PI * 2);
          context.stroke();
        }
      }
      context.restore();
    };

    // One clip per Split pane; Reality and Belief paint unclipped.
    for (const pane of perspectivePanes(mode, width)) {
      if (pane.bounds) {
        context.save();
        context.beginPath();
        context.rect(pane.bounds.minimumX, 0, pane.bounds.maximumX - pane.bounds.minimumX, height);
        context.clip();
      }
      const scopedEvents = state
        ? perspectiveEvents(scenario, state, events, pane.view, beliefSideId)
        : events;
      drawFalls(scopedEvents);
      drawMarkers(
        pane.view === 'reality' ? realityMarkers(state) : beliefMarkers(scenario, state, beliefSideId),
        pane.bounds,
      );
      drawEncounters(pane);
      drawReintegrations(scopedEvents);
      if (pane.bounds) context.restore();
    }

    const paneLabelRects: LabelRect[] = [];
    if (mode === 'split') {
      context.strokeStyle = 'rgba(35,31,26,.7)';
      context.beginPath();
      context.moveTo(width / 2, 0);
      context.lineTo(width / 2, height);
      context.stroke();
      context.font = '600 10px system-ui';
      context.fillStyle = '#342f28';
      context.textAlign = 'left';
      context.textBaseline = 'alphabetic';
      for (const [text, x] of [['REALITY', width / 2 - 52], ['BELIEF', width / 2 + 16]] as const) {
        const metrics = context.measureText(text);
        paneLabelRects.push({
          left: x,
          top: 22 - positiveOr(metrics.actualBoundingBoxAscent, 8),
          right: x + metrics.width,
          bottom: 22 + positiveOr(metrics.actualBoundingBoxDescent, 2),
        });
        context.fillText(text, x, 22);
      }
    }

    if (state && !contactPresetAppliedRef.current && width > 0 && height > 0) {
      const requestedState = new URLSearchParams(window.location.search).get('contact');
      const requested = requestedState
        ? state.engagements.find((engagement) => engagement.active &&
          engagement.state === requestedState)
        : undefined;
      const hit = requested
        ? encounterHitsRef.current.find((candidate) => candidate.engagementId === requested.id)
        : undefined;
      if (hit) {
        contactPresetAppliedRef.current = true;
        setDetail({ ...hit, point: hit });
      }
    }

    // Landmark labels: deterministic placement clear of markers, dots, pane labels and chrome.
    const obstacles: LabelRect[] = [
      ...markerHitsRef.current.map((hit) => markerObstacle(hit)),
      ...encounterHitsRef.current.map((hit) => ({
        left: hit.x - 5, top: hit.y - 5, right: hit.x + 5, bottom: hit.y + 5,
      })),
      ...paneLabelRects,
      ...chromeObstacles(canvas),
    ];
    if (nextScaleRuler.groundMeters > 0) {
      // The ruler and its caption, from this paint's scale (the DOM ruler may lag one render).
      const halfWidth = Math.max(nextScaleRuler.screenPixels / 2, 30);
      obstacles.push({ left: width / 2 - halfWidth, top: height - 36, right: width / 2 + halfWidth, bottom: height - 14 });
    }
    const labelFonts = new Map<string, string>();
    const requests: LabelRequest[] = [];
    context.textBaseline = 'alphabetic';
    for (const id of MAP_LABEL_LANDMARK_IDS) {
      const landmark = scenario.terrain.landmarks.find((item) => item.id === id);
      if (!landmark) continue;
      const [x, y] = localPoint(landmark.position.lat, landmark.position.lon);
      const size = id.includes('hill') ? 11 : 9;
      const font = `${size}px Georgia, serif`;
      const text = landmark.name.toUpperCase();
      context.font = font;
      const metrics = context.measureText(text);
      labelFonts.set(id, font);
      requests.push({
        id,
        text,
        anchor: screen(x, y),
        width: metrics.width,
        ascent: positiveOr(metrics.actualBoundingBoxAscent, size * 0.8),
        descent: positiveOr(metrics.actualBoundingBoxDescent, size * 0.25),
      });
    }
    const placedLabels = layoutLabels(requests, obstacles, { left: 0, top: 0, right: width, bottom: height });
    context.fillStyle = 'rgba(48,41,33,.86)';
    for (const { anchor } of requests) context.fillRect(anchor.x - 1, anchor.y - 1, 2, 2);
    for (const placed of placedLabels) {
      context.font = labelFonts.get(placed.id) ?? '9px Georgia, serif';
      context.textAlign = placed.align;
      context.fillText(placed.text, placed.x, placed.y);
    }
  }, [
    assetRevision, events, fallMarkersEnabled, leaderId, legendOpen, lossesOpen, mode, parametersOpen,
    railOpen, runId, scenario, state, view, viewportRevision,
  ]);

  useEffect(() => {
    const canvas = viewshedCanvasRef.current;
    if (!canvas || !viewshedEnabled || !leaderId) return;
    const context = canvas.getContext('2d');
    if (!context) return;

    const ratio = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const pixelWidth = Math.round(width * ratio);
    const pixelHeight = Math.round(height * ratio);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);

    const active = viewshed?.current.leaderId === leaderId ? viewshed : undefined;
    const plan = viewshedLayerPlan(true, active);
    // Repaint the stable darkness directly; never clear the overlay between worker results.
    context.globalCompositeOperation = 'source-over';
    context.globalAlpha = 1;
    context.fillStyle = `rgba(31,30,28,${plan.scrimAlpha})`;
    context.fillRect(0, 0, width, height);
    if (!active) return;

    const mask = document.createElement('canvas');
    mask.width = active.current.width;
    mask.height = active.current.height;
    const maskContext = mask.getContext('2d');
    if (!maskContext) return;
    const pixels = maskContext.createImageData(mask.width, mask.height);
    const compatiblePrevious = active.previous &&
      active.previous.width === active.current.width &&
      active.previous.height === active.current.height
      ? active.previous.values : undefined;
    for (let row = 0; row < mask.height; row += 1) {
      const northRow = mask.height - 1 - row;
      for (let column = 0; column < mask.width; column += 1) {
        const source = row * mask.width + column;
        const target = (northRow * mask.width + column) * 4;
        pixels.data[target] = 255;
        pixels.data[target + 1] = 255;
        pixels.data[target + 2] = 255;
        pixels.data[target + 3] = blendedViewshedValue(
          compatiblePrevious,
          active.current.values,
          source,
          active.mix,
        );
      }
    }
    maskContext.putImageData(pixels, 0, 0);

    const { mapWidth, mapHeight, baseScale, offsetX, offsetY } = mapFrame(canvas, scenario);
    const mapOrigin = transformPoint({ x: offsetX, y: offsetY }, view);
    context.globalCompositeOperation = 'destination-out';
    context.imageSmoothingEnabled = true;
    context.drawImage(
      mask,
      mapOrigin.x,
      mapOrigin.y,
      mapWidth * baseScale * view.scale,
      mapHeight * baseScale * view.scale,
    );
    context.globalCompositeOperation = 'source-over';
  }, [leaderId, scenario, view, viewshed, viewshedEnabled, viewportRevision]);

  const canvasPoint = (event: React.MouseEvent<HTMLCanvasElement>): ScreenPoint => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  };
  const hitsAt = (point: ScreenPoint) => {
    const canvas = canvasRef.current;
    const bounds = canvas?.getBoundingClientRect();
    const visible = (hit: MarkerHit | EncounterHit) => isCurrentTooltip(hit) && bounds &&
      distance(hit, point) <= 12 &&
      document.elementFromPoint(bounds.left + hit.x, bounds.top + hit.y) === canvas;
    return mapHitsAt(point, markerHitsRef.current.filter(visible), encounterHitsRef.current.filter(visible));
  };
  const clearTooltips = () => setDetail(undefined);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const bounds = canvas.getBoundingClientRect();
      setView((current) => zoomMapView(current, Math.exp(-event.deltaY * 0.0015), {
        x: event.clientX - bounds.left,
        y: event.clientY - bounds.top,
      }));
      lastTapRef.current = undefined;
      setDetail(undefined);
    };
    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheel);
  }, []);

  const focusMarker = (marker: MarkerHit) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { railRight, panelLeft } = canvasCorridor(canvas);
    setView(focusMarkerView(
      { id: marker.unitId, base: marker.base, hitBounds: marker.hitBounds },
      marker.paneBases,
      {
        viewport: { width: canvas.clientWidth, height: canvas.clientHeight },
        railRight,
        panelLeft,
      },
    ));
    lastTapRef.current = undefined;
    clearTooltips();
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const point = canvasPoint(event);
    pointersRef.current.set(event.pointerId, point);
    pointerMovedRef.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const point = canvasPoint(event);
    const previous = pointersRef.current.get(event.pointerId);
    if (!previous) {
      const { hover } = hitsAt(point);
      setDetail(hover && { ...hover, point });
      return;
    }
    const pointers = pointersRef.current;
    if (pointers.size === 1) {
      const deltaX = point.x - previous.x;
      const deltaY = point.y - previous.y;
      if (Math.hypot(deltaX, deltaY) > 0) {
        pointerMovedRef.current = true;
        lastTapRef.current = undefined;
        setView((current) => panMapView(current, deltaX, deltaY));
        clearTooltips();
      }
    } else if (pointers.size === 2) {
      const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)?.[1];
      if (other) {
        const previousCenter = { x: (previous.x + other.x) / 2, y: (previous.y + other.y) / 2 };
        const nextCenter = { x: (point.x + other.x) / 2, y: (point.y + other.y) / 2 };
        const factor = distance(point, other) / Math.max(1, distance(previous, other));
        pointerMovedRef.current = true;
        lastTapRef.current = undefined;
        setView((current) => zoomMapView(
          panMapView(current, nextCenter.x - previousCenter.x, nextCenter.y - previousCenter.y),
          factor,
          nextCenter,
        ));
        clearTooltips();
      }
    }
    pointers.set(event.pointerId, point);
  };
  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const point = canvasPoint(event);
    pointersRef.current.delete(event.pointerId);
    if (!pointerMovedRef.current) {
      const { marker, press } = hitsAt(point);
      setDetail(press && { ...press, point, ...(event.pointerType === 'touch' ? { pinned: true } : {}) });
      if (event.pointerType === 'touch') {
        if (!marker) {
          lastTapRef.current = undefined;
        } else {
          const tap: TapRecord = {
            time: performance.now(),
            point,
            unitId: marker.unitId,
            pane: marker.hitBounds,
            viewportRevision,
          };
          if (isMarkerDoubleTap(lastTapRef.current, tap)) {
            focusMarker(marker);
            lastTapRef.current = undefined;
          } else {
            lastTapRef.current = tap;
          }
        }
      }
    }
  };

  return (
    <div className="map-stage">
      <canvas
        ref={canvasRef}
        className="battle-map"
        aria-label="Battle map"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={(event) => pointersRef.current.delete(event.pointerId)}
        onPointerLeave={(event) => {
          // A touch pointer leaves immediately on lift. Keep its selection until the next action.
          if (event.pointerType !== 'touch' && pointersRef.current.size === 0 && !detail?.pinned) clearTooltips();
        }}
        onDoubleClick={(event) => {
          const { marker } = hitsAt(canvasPoint(event));
          if (marker) focusMarker(marker);
        }}
      />
      {viewshedLayerPlan(viewshedEnabled && Boolean(leaderId), viewshed).renderOverlay && (
        <canvas
          ref={viewshedCanvasRef}
          className="viewshed-overlay"
          aria-hidden="true"
          data-crossfade={Boolean(viewshed?.previous)}
          data-mix={viewshed?.mix ?? 0}
          data-current-tick={viewshed?.current.tick ?? ''}
          data-previous-tick={viewshed?.previous?.tick ?? ''}
        />
      )}

      <div className="map-title" data-parameters-open={parametersOpen ? 'true' : 'false'}>
        <p className="map-title-name">Little Bighorn</p>
        <p className="map-title-clock">JUNE 25, 1876 · SCENARIO CLOCK</p>
      </div>

      <div className="map-tools" aria-label="Map controls">
        <button type="button" onClick={() => { lastTapRef.current = undefined; setView(resetMapView()); clearTooltips(); }}>
          Reset view
        </button>
        <button
          type="button"
          role="switch"
          aria-checked={fallMarkersEnabled}
          onClick={() => setFallMarkersEnabled(nextFallMarkerVisibility)}
        >
          Falls {fallMarkersEnabled ? 'on' : 'off'}
        </button>
        <button type="button" aria-expanded={legendOpen} onClick={() => setLegendOpen((open) => !open)}>
          Legend {legendOpen ? '−' : '+'}
        </button>
        {legendOpen && (
          <section className="map-legend" aria-label="Map legend">
            <p className="legend-heading">Formation glyphs</p>
            <dl>
              {FORMATION_LEGEND.map((item) => (
                <div key={item.label}>
                  <dt><b>{item.glyph}</b>{item.label}</dt>
                  <dd>{item.detail}</dd>
                </div>
              ))}
            </dl>
            <p className="legend-heading">Map states</p>
            <dl>
              <div>
                <dt>Contact dot</dt>
                <dd>Click or tap to inspect an encounter where markers overlap.</dd>
              </div>
              {STATE_LEGEND.map((item) => (
                <div key={item.label}>
                  <dt>
                    <i className={`legend-symbol ${item.symbol}`} style={item.symbol === 'halo' ? {
                      width: 11, height: 11, marginRight: 9, borderRadius: '50%',
                      border: `2px solid ${haloColor}`,
                      boxShadow: `0 0 0 1px ${haloOutline}, inset 0 0 0 1px ${haloOutline}`,
                    } : undefined} />
                    {item.label}
                  </dt>
                  <dd>{item.detail}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </div>

      {scaleRuler && scaleRuler.groundMeters > 0 && (
        <div
          className="scale-ruler"
          aria-label={`Map scale ${scaleRuler.label}`}
          data-ground-meters={scaleRuler.groundMeters}
          data-screen-pixels={scaleRuler.screenPixels}
          style={{ width: scaleRuler.screenPixels }}
        >
          <span>{scaleRuler.label}</span>
        </div>
      )}

      {tooltip && isCurrentTooltip(tooltip) && (
        <aside
          ref={tooltipRef}
          className={`unit-tooltip${tooltip.ghosted ? ' ghost-tooltip' : ''}`}
          role="tooltip"
          data-unit-id={tooltip.unitId}
        >
          <strong>{tooltip.tooltip.title}</strong>
          <span>{tooltip.tooltip.side}</span>
          {(tooltip.tooltip.companyCommander || tooltip.tooltip.contingent) && (
            <section className="scenario-assignment">
              <b>Scenario assignment</b>
              <dl>
                {tooltip.tooltip.companyCommander && (
                  <div><dt>Commander</dt><dd>{tooltip.tooltip.companyCommander}</dd></div>
                )}
                {tooltip.tooltip.contingent && (
                  <div><dt>Contingent</dt><dd>{tooltip.tooltip.contingent}</dd></div>
                )}
              </dl>
            </section>
          )}
          <dl>
            <div><dt>Strength</dt><dd>{tooltip.tooltip.strength}</dd></div>
            <div><dt>Formation</dt><dd>{tooltip.tooltip.formation}</dd></div>
            <div><dt>State</dt><dd>{tooltip.tooltip.mounted}</dd></div>
            <div><dt>Morale</dt><dd>{tooltip.tooltip.morale}</dd></div>
            <div><dt>Order</dt><dd>{tooltip.tooltip.order}</dd></div>
            {tooltip.tooltip.outcome && (
              <div><dt>Outcome</dt><dd>{tooltip.tooltip.outcome}</dd></div>
            )}
          </dl>
          {tooltip.tooltip.condition && <p>{tooltip.tooltip.condition}</p>}
          {tooltip.tooltip.stale && <p>{tooltip.tooltip.stale}</p>}
          {tooltip.clustered && (
            <p>Co-located marker fanned for clarity. Its tether returns to the recorded position; moving columns retain their simulated march spacing.</p>
          )}
        </aside>
      )}
      {encounterTooltip && isCurrentTooltip(encounterTooltip) && (
        <aside
          ref={tooltipRef}
          className="unit-tooltip encounter-tooltip"
          role="tooltip"
          data-engagement-id={encounterTooltip.engagementId}
        >
          <strong>{encounterTooltip.tooltip.title}</strong>
          <span>{encounterTooltip.tooltip.description}</span>
          <dl>
            <div><dt>State</dt><dd>{encounterTooltip.tooltip.state}</dd></div>
            <div><dt>Units</dt><dd>{encounterTooltip.tooltip.unitPair}</dd></div>
            <div><dt>Range</dt><dd>{encounterTooltip.tooltip.rangeBand}</dd></div>
            <div><dt>Intensity</dt><dd>{encounterTooltip.tooltip.intensity}</dd></div>
          </dl>
        </aside>
      )}
    </div>
  );
}
