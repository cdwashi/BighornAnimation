import type { SimEvent } from '../../engine/src/events';
import type {
  EngagementDescriptor,
  PositionMeters,
  SimState,
  UnitRuntime,
} from '../../engine/src/state';
import type { Scenario } from '../../src/schema/scenario-schema';
import type { HorizontalBounds } from './map-hit-priority';
import type { UnitTooltipContent } from './map-interactions';

/**
 * D143 perspective helpers. Reality shows the live simulation; Belief shows only
 * what the selected side knows (its own units live, enemies at their believed
 * positions). These helpers are pure so the map, its hit-testing and the unit
 * tests all derive the same per-pane layers.
 */

export type MapMode = 'reality' | 'belief' | 'split';
export type PaneView = 'reality' | 'belief';

export interface PerspectivePane {
  view: PaneView;
  bounds?: HorizontalBounds;
}

export function perspectivePanes(mode: MapMode, width: number): PerspectivePane[] {
  if (mode === 'reality') return [{ view: 'reality' }];
  if (mode === 'belief') return [{ view: 'belief' }];
  return [
    { view: 'reality', bounds: { minimumX: 0, maximumX: width / 2 } },
    { view: 'belief', bounds: { minimumX: width / 2, maximumX: width } },
  ];
}

export interface PerspectiveMarker {
  unit: UnitRuntime;
  x: number;
  y: number;
  ghosted: boolean;
  ghostLastSeenTick?: number;
  beliefSideId?: string;
}

export function realityMarkers(state: SimState | undefined): PerspectiveMarker[] {
  return state?.units.map((unit) => ({
    unit,
    x: unit.position.x,
    y: unit.position.y,
    ghosted: false,
  })) ?? [];
}

/** Friendly units live; enemies only where the side's believed picture places them. */
export function beliefMarkers(
  scenario: Scenario,
  state: SimState | undefined,
  sideId: string | undefined,
): PerspectiveMarker[] {
  if (!state || sideId === undefined) return [];
  const picture = state.believedPictures[sideId] ?? {};
  const markers: PerspectiveMarker[] = [];
  for (const unit of state.units) {
    if (scenario.units[unit.unitIndex]?.sideId === sideId) {
      markers.push({
        unit, x: unit.position.x, y: unit.position.y, ghosted: false, beliefSideId: sideId,
      });
      continue;
    }
    const contact = picture[unit.id];
    if (!contact || contact.status === 'never') continue;
    const ghosted = contact.status === 'lastKnown';
    markers.push({
      unit,
      x: contact.lastSeenPos.x,
      y: contact.lastSeenPos.y,
      ghosted,
      ghostLastSeenTick: ghosted ? contact.lastSeenTick : undefined,
      beliefSideId: sideId,
    });
  }
  return markers;
}

/** Side of a unit or courier (both are engagement entities and spotting targets). */
export function entitySideId(scenario: Scenario, state: SimState, id: string): string | undefined {
  const unit = state.units.find((candidate) => candidate.id === id);
  if (unit) return scenario.units[unit.unitIndex]?.sideId;
  return state.couriers.find((courier) => courier.id === id)?.sideId;
}

export function isSpottedBy(state: SimState, sideId: string, id: string): boolean {
  return state.believedPictures[sideId]?.[id]?.status === 'spotted';
}

function entityPosition(state: SimState, id: string): PositionMeters | undefined {
  return state.units.find((unit) => unit.id === id)?.position ??
    state.couriers.find((courier) => courier.id === id)?.position;
}

export interface PerspectiveEncounter {
  engagement: EngagementDescriptor;
  /** Endpoint of engagement.unitIds[0]. */
  from: PositionMeters;
  /** Endpoint of engagement.unitIds[1]. */
  to: PositionMeters;
  /** Belief only: the enemy end, drawn at its last seen position. */
  anchoredEnemyId?: string;
}

/**
 * Active encounters for one pane, in state.engagements order. Belief keeps only
 * contacts with exactly one friendly end whose enemy is currently spotted by
 * the side; the engine opens contact when either side spots, so the selected
 * side may not know about a live fight.
 */
export function perspectiveEncounters(
  scenario: Scenario,
  state: SimState,
  view: PaneView,
  sideId?: string,
): PerspectiveEncounter[] {
  if (view === 'belief' && sideId === undefined) return [];
  const result: PerspectiveEncounter[] = [];
  for (const engagement of state.engagements) {
    if (!engagement.active) continue;
    const [leftId, rightId] = engagement.unitIds;
    const left = entityPosition(state, leftId);
    const right = entityPosition(state, rightId);
    if (!left || !right) continue;
    if (view === 'reality') {
      result.push({ engagement, from: left, to: right });
      continue;
    }
    const side = sideId as string;
    const leftFriendly = entitySideId(scenario, state, leftId) === side;
    const rightFriendly = entitySideId(scenario, state, rightId) === side;
    if (leftFriendly === rightFriendly) continue;
    const enemyId = leftFriendly ? rightId : leftId;
    const contact = state.believedPictures[side]?.[enemyId];
    if (contact?.status !== 'spotted') continue;
    const believed = { ...contact.lastSeenPos };
    result.push({
      engagement,
      from: leftFriendly ? left : believed,
      to: leftFriendly ? believed : right,
      anchoredEnemyId: enemyId,
    });
  }
  return result;
}

const SIDE_SCOPED_EVENTS: ReadonlySet<SimEvent['type']> = new Set([
  'casualty-resolution',
  'unit-destroyed',
  'leader-killed',
  'courier-killed',
  'rout-reintegrated',
]);

/** Side whose loss or recovery the event depicts (the victim, not the attacker). */
export function eventSubjectSideId(
  scenario: Scenario,
  state: SimState,
  event: SimEvent,
): string | undefined {
  switch (event.type) {
    case 'casualty-resolution':
    case 'courier-killed':
      return event.targetUnitId ? entitySideId(scenario, state, event.targetUnitId) : undefined;
    case 'unit-destroyed':
      return entitySideId(scenario, state, event.unitId);
    case 'leader-killed': {
      const leader = event.leaderId
        ? scenario.leaders.find((candidate) => candidate.id === event.leaderId)
        : undefined;
      return leader?.sideId ?? entitySideId(scenario, state, event.unitId);
    }
    case 'rout-reintegrated':
      // targetUnitId is the protector the routed unit rallied on (morale.ts).
      return entitySideId(scenario, state, event.targetUnitId ?? event.unitId);
    default:
      return undefined;
  }
}

/**
 * Reality returns the input array itself. Belief drops falls, destructions,
 * deaths and reintegrations that did not happen to the side's own entities;
 * every other event passes through.
 */
export function perspectiveEvents(
  scenario: Scenario,
  state: SimState,
  events: readonly SimEvent[],
  view: PaneView,
  sideId?: string,
): readonly SimEvent[] {
  if (view === 'reality') return events;
  return events.filter((event) => !SIDE_SCOPED_EVENTS.has(event.type) ||
    (sideId !== undefined && eventSubjectSideId(scenario, state, event) === sideId));
}

export type TooltipPerspective = 'reality' | 'friendly' | 'spotted-enemy' | 'ghost';

export function markerPerspective(scenario: Scenario, marker: PerspectiveMarker): TooltipPerspective {
  if (marker.beliefSideId === undefined) return 'reality';
  if (scenario.units[marker.unit.unitIndex]?.sideId === marker.beliefSideId) return 'friendly';
  return marker.ghosted ? 'ghost' : 'spotted-enemy';
}

export const UNKNOWN_FIELD = 'Unknown';

export interface PerspectiveTooltipContent extends UnitTooltipContent {
  outcome?: string;
}

export function redactUnitTooltip(
  content: UnitTooltipContent,
  perspective: TooltipPerspective,
): PerspectiveTooltipContent {
  switch (perspective) {
    case 'reality':
    case 'friendly':
      return content;
    case 'spotted-enemy':
      return { ...content, order: UNKNOWN_FIELD };
    case 'ghost':
      // A fresh object: no live field (condition, assignment, strength...) may pass through.
      return {
        title: content.title,
        side: content.side,
        stale: content.stale,
        strength: UNKNOWN_FIELD,
        formation: UNKNOWN_FIELD,
        mounted: UNKNOWN_FIELD,
        morale: UNKNOWN_FIELD,
        order: UNKNOWN_FIELD,
        outcome: UNKNOWN_FIELD,
      };
  }
}

export const GHOST_MARKER = {
  radius: 6,
  dash: [3, 2],
  lineWidth: 1.4,
  alpha: 0.4,
  ink: '#5b5446',
} as const;
