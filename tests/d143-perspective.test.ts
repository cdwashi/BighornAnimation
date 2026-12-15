import { describe, expect, it } from 'vitest';

import { positionedLosses, recentReintegrations } from '../app/lib/combat-ui.js';
import { mapHitsAt, type MarkerTarget } from '../app/lib/map-hit-priority.js';
import { buildUnitTooltip } from '../app/lib/map-interactions.js';
import {
  GHOST_MARKER,
  UNKNOWN_FIELD,
  beliefMarkers,
  entitySideId,
  eventSubjectSideId,
  isSpottedBy,
  markerPerspective,
  perspectiveEncounters,
  perspectiveEvents,
  perspectivePanes,
  realityMarkers,
  redactUnitTooltip,
  type PerspectiveMarker,
} from '../app/lib/perspective-view.js';
import scenarioData from '../data/scenarios/little-bighorn-1876/scenario.json';
import type { SimEvent } from '../engine/src/events.js';
import {
  initializeState,
  type CourierRuntime,
  type EngagementDescriptor,
  type SimState,
} from '../engine/src/state.js';
import type { Scenario } from '../src/schema/scenario-schema.js';

const scenario = scenarioData as unknown as Scenario;
const US = 'us-7th-cavalry';
const COALITION = 'lakota-cheyenne-coalition';

function fixture() {
  const unused = (): never => { throw new Error('Unexpected terrain query'); };
  const state = initializeState(scenario, {
    toLocal: (lat, lon) => [lon, lat],
    gridForPath: unused,
    movementAtMeters: unused,
    elevationAtMeters: unused,
  }, 0);
  const unit = (id: string) => state.units.find((item) => item.id === id)!;
  // Deterministic, distinct live positions.
  state.units.forEach((item, index) => { item.position = { x: 100 + index * 10, y: 500 - index * 5 }; });
  const courier: CourierRuntime = {
    id: 'courier-martin',
    name: 'Trumpeter Martin',
    sideId: US,
    orderIndex: 0,
    departureTick: 0,
    position: { x: 42, y: 43 },
    path: [],
    pathIndex: 0,
    active: true,
    alive: true,
    delivered: false,
  };
  state.couriers = [courier];
  state.believedPictures = {
    [US]: {
      'gall-band': { status: 'spotted', lastSeenTick: 0, lastSeenPos: { x: 5, y: 6 } },
      'crazy-horse-band': { status: 'lastKnown', lastSeenTick: 12, lastSeenPos: { x: 7, y: 8 } },
      'hunkpapa-pool': { status: 'never', lastSeenTick: 0, lastSeenPos: { x: 9, y: 9 } },
    },
    [COALITION]: {
      'co-e': { status: 'spotted', lastSeenTick: 0, lastSeenPos: { x: 11, y: 12 } },
      'courier-martin': { status: 'spotted', lastSeenTick: 0, lastSeenPos: { x: 40, y: 41 } },
    },
  };
  return { state, unit, courier };
}

function engagement(id: string, unitIds: [string, string], active = true): EngagementDescriptor {
  return {
    id, unitIds, active, state: 'FIREFIGHT', rangeMeters: 200, rangeBand: 'MEDIUM',
    intensity: 0.5, startedTick: 0, updatedTick: 0,
  };
}

let sequence = 0;
function event(fields: Omit<SimEvent, 'sequence' | 'tick'> & { tick?: number }): SimEvent {
  sequence += 1;
  return { tick: 0, sequence, ...fields };
}

const sideOfUnit = (state: SimState, id: string) =>
  scenario.units[state.units.find((unit) => unit.id === id)!.unitIndex].sideId;

describe('D143 perspective panes and markers', () => {
  it('splits only Split mode into a Reality half and a Belief half', () => {
    expect(perspectivePanes('reality', 1280)).toEqual([{ view: 'reality' }]);
    expect(perspectivePanes('belief', 1280)).toEqual([{ view: 'belief' }]);
    expect(perspectivePanes('split', 1280)).toEqual([
      { view: 'reality', bounds: { minimumX: 0, maximumX: 640 } },
      { view: 'belief', bounds: { minimumX: 640, maximumX: 1280 } },
    ]);
  });

  it('draws every unit live in Reality', () => {
    const { state } = fixture();
    expect(realityMarkers(undefined)).toEqual([]);
    const markers = realityMarkers(state);
    expect(markers).toHaveLength(state.units.length);
    markers.forEach((marker, index) => {
      expect(marker.unit).toBe(state.units[index]);
      expect(marker).toEqual({
        unit: state.units[index],
        x: state.units[index].position.x,
        y: state.units[index].position.y,
        ghosted: false,
      });
    });
  });

  it('draws friendlies live and enemies only at their believed positions', () => {
    const { state, unit } = fixture();
    expect(beliefMarkers(scenario, undefined, US)).toEqual([]);
    expect(beliefMarkers(scenario, state, undefined)).toEqual([]);
    const markers = beliefMarkers(scenario, state, US);
    const friendlies = state.units.filter((item) => sideOfUnit(state, item.id) === US);
    expect(markers).toHaveLength(friendlies.length + 2);
    for (const friendly of friendlies) {
      expect(markers.find((marker) => marker.unit === friendly)).toEqual({
        unit: friendly, x: friendly.position.x, y: friendly.position.y,
        ghosted: false, beliefSideId: US,
      });
    }
    expect(markers.find((marker) => marker.unit.id === 'gall-band')).toEqual({
      unit: unit('gall-band'), x: 5, y: 6, ghosted: false,
      ghostLastSeenTick: undefined, beliefSideId: US,
    });
    expect(markers.find((marker) => marker.unit.id === 'crazy-horse-band')).toEqual({
      unit: unit('crazy-horse-band'), x: 7, y: 8, ghosted: true,
      ghostLastSeenTick: 12, beliefSideId: US,
    });
    // 'never' and unpictured enemies are absent.
    expect(markers.some((marker) => marker.unit.id === 'hunkpapa-pool')).toBe(false);
    expect(markers.some((marker) => marker.unit.id === 'oglala-pool')).toBe(false);
    // Paint order follows state.units.
    const order = markers.map((marker) => state.units.indexOf(marker.unit));
    expect(order).toEqual([...order].sort((left, right) => left - right));
  });

  it('resolves unit and courier sides and current spotting', () => {
    const { state } = fixture();
    expect(entitySideId(scenario, state, 'co-f')).toBe(US);
    expect(entitySideId(scenario, state, 'gall-band')).toBe(COALITION);
    expect(entitySideId(scenario, state, 'courier-martin')).toBe(US);
    expect(entitySideId(scenario, state, 'nobody')).toBeUndefined();
    expect(isSpottedBy(state, US, 'gall-band')).toBe(true);
    expect(isSpottedBy(state, US, 'crazy-horse-band')).toBe(false);
    expect(isSpottedBy(state, US, 'hunkpapa-pool')).toBe(false);
    expect(isSpottedBy(state, US, 'oglala-pool')).toBe(false);
    expect(isSpottedBy(state, 'no-side', 'gall-band')).toBe(false);
    expect(isSpottedBy(state, COALITION, 'courier-martin')).toBe(true);
  });
});

describe('D143 perspective encounters', () => {
  function withEngagements() {
    const { state, unit, courier } = fixture();
    state.engagements = [
      engagement('friendly-first', ['co-f', 'gall-band']),
      engagement('enemy-first', ['gall-band', 'co-l']),
      engagement('one-sided', ['co-e', 'oglala-pool']),
      engagement('stale-enemy', ['crazy-horse-band', 'co-c']),
      engagement('courier', ['courier-martin', 'gall-band']),
      engagement('inactive', ['co-i', 'gall-band'], false),
      engagement('missing-end', ['co-f', 'nobody']),
      engagement('same-side', ['co-f', 'co-c']),
    ];
    return { state, unit, courier };
  }

  it('draws every active contact at live positions in Reality, in engagement order', () => {
    const { state, unit, courier } = withEngagements();
    const encounters = perspectiveEncounters(scenario, state, 'reality');
    expect(encounters.map(({ engagement: item }) => item.id)).toEqual([
      'friendly-first', 'enemy-first', 'one-sided', 'stale-enemy', 'courier', 'same-side',
    ]);
    for (const encounter of encounters) {
      expect(encounter.engagement).toBe(state.engagements.find(({ id }) => id === encounter.engagement.id));
      expect(encounter.anchoredEnemyId).toBeUndefined();
    }
    expect(encounters[0].from).toEqual(unit('co-f').position);
    expect(encounters[0].to).toEqual(unit('gall-band').position);
    expect(encounters[4].from).toEqual(courier.position);
    expect(perspectiveEncounters(scenario, state, 'reality', US)).toEqual(encounters);
  });

  it('anchors only spotted enemies at their last seen position in Belief, for either end order', () => {
    const { state, unit, courier } = withEngagements();
    const encounters = perspectiveEncounters(scenario, state, 'belief', US);
    expect(encounters.map(({ engagement: item }) => item.id)).toEqual([
      'friendly-first', 'enemy-first', 'courier',
    ]);
    expect(encounters[0]).toEqual({
      engagement: state.engagements[0],
      from: unit('co-f').position,
      to: { x: 5, y: 6 },
      anchoredEnemyId: 'gall-band',
    });
    expect(encounters[1]).toEqual({
      engagement: state.engagements[1],
      from: { x: 5, y: 6 },
      to: unit('co-l').position,
      anchoredEnemyId: 'gall-band',
    });
    // A friendly courier end stays live.
    expect(encounters[2]).toEqual({
      engagement: state.engagements[4],
      from: courier.position,
      to: { x: 5, y: 6 },
      anchoredEnemyId: 'gall-band',
    });
    // The believed position is copied, never the live enemy position.
    expect(encounters[0].to).not.toEqual(unit('gall-band').position);
  });

  it('omits a contact the selected side has not spotted although it exists in Reality', () => {
    const { state, unit } = withEngagements();
    const reality = perspectiveEncounters(scenario, state, 'reality');
    expect(reality.some(({ engagement: item }) => item.id === 'one-sided')).toBe(true);
    const us = perspectiveEncounters(scenario, state, 'belief', US);
    expect(us.some(({ engagement: item }) => item.id === 'one-sided')).toBe(false);
    expect(us.some(({ engagement: item }) => item.id === 'stale-enemy')).toBe(false);
    // The coalition spotted co-e, so the same contact is in its Belief.
    const coalition = perspectiveEncounters(scenario, state, 'belief', COALITION);
    expect(coalition.map(({ engagement: item }) => item.id)).toEqual(['one-sided', 'courier']);
    expect(coalition[0]).toEqual({
      engagement: state.engagements[2],
      from: { x: 11, y: 12 },
      to: unit('oglala-pool').position,
      anchoredEnemyId: 'co-e',
    });
    expect(coalition[1]).toEqual({
      engagement: state.engagements[4],
      from: { x: 40, y: 41 },
      to: unit('gall-band').position,
      anchoredEnemyId: 'courier-martin',
    });
  });

  it('draws no Belief encounter without a selected side', () => {
    const { state } = withEngagements();
    expect(perspectiveEncounters(scenario, state, 'belief')).toEqual([]);
  });
});

describe('D143 perspective events', () => {
  function scenarioEvents() {
    const { state, unit } = fixture();
    unit('co-f').casualties = 50;
    unit('gall-band').casualties = 80;
    const at = { x: 1, y: 2 };
    const events = [
      event({ type: 'casualty-resolution', unitId: 'co-f', targetUnitId: 'gall-band', casualties: 30, position: at }),
      event({ type: 'casualty-resolution', unitId: 'gall-band', targetUnitId: 'co-f', casualties: 20, position: at }),
      event({ type: 'unit-destroyed', unitId: 'co-f', position: at }),
      event({ type: 'unit-destroyed', unitId: 'gall-band', position: at }),
      event({ type: 'leader-killed', unitId: 'co-f', leaderId: 'custer', casualties: 1, position: at }),
      event({ type: 'leader-killed', unitId: 'gall-band', leaderId: 'gall', casualties: 1, position: at }),
      event({
        type: 'courier-killed', unitId: 'gall-band', targetUnitId: 'courier-martin',
        courierId: 'courier-martin', casualties: 1, position: at,
      }),
      event({ type: 'rout-reintegrated', unitId: 'co-c', targetUnitId: 'co-e' }),
      event({ type: 'rout-reintegrated', unitId: 'gall-band', targetUnitId: 'crazy-horse-band' }),
      event({ type: 'morale-state', unitId: 'gall-band', moraleState: 'BROKEN' }),
    ];
    return { state, events };
  }

  it('attributes each loss or recovery to the victim or protector side', () => {
    const { state, events } = scenarioEvents();
    expect(events.map((item) => eventSubjectSideId(scenario, state, item))).toEqual([
      COALITION, US, US, COALITION, US, COALITION, US, US, COALITION, undefined,
    ]);
    // The leader's own side wins over the unit carrying the event.
    expect(eventSubjectSideId(scenario, state, event({
      type: 'leader-killed', unitId: 'gall-band', leaderId: 'custer',
    }))).toBe(US);
    // Fallbacks: unknown leader uses the unit; reintegration without protector uses the unit.
    expect(eventSubjectSideId(scenario, state, event({
      type: 'leader-killed', unitId: 'gall-band', leaderId: 'nobody',
    }))).toBe(COALITION);
    expect(eventSubjectSideId(scenario, state, event({
      type: 'rout-reintegrated', unitId: 'co-c',
    }))).toBe(US);
    expect(eventSubjectSideId(scenario, state, event({
      type: 'casualty-resolution', unitId: 'co-f',
    }))).toBeUndefined();
  });

  it('returns the same array in Reality and only the side\'s own losses in Belief', () => {
    const { state, events } = scenarioEvents();
    expect(perspectiveEvents(scenario, state, events, 'reality')).toBe(events);
    expect(perspectiveEvents(scenario, state, events, 'reality', US)).toBe(events);
    const us = perspectiveEvents(scenario, state, events, 'belief', US);
    expect(us).toEqual([events[1], events[2], events[4], events[6], events[7], events[9]]);
    const coalition = perspectiveEvents(scenario, state, events, 'belief', COALITION);
    expect(coalition).toEqual([events[0], events[3], events[5], events[8], events[9]]);
    // No side selected: the five side-scoped types are all withheld.
    expect(perspectiveEvents(scenario, state, events, 'belief')).toEqual([events[9]]);
  });

  it('keeps the terminal residual correct after Belief filtering', () => {
    const { state, events } = scenarioEvents();
    const reality = positionedLosses(state, events);
    expect(reality.map(({ id, weight }) => [id, weight])).toEqual([
      [`loss:${events[0].sequence}`, 30],
      [`loss:${events[1].sequence}`, 20],
      [`loss:${events[4].sequence}`, 1],
      [`loss:${events[5].sequence}`, 1],
      [`loss:${events[6].sequence}`, 1],
      [`terminal-loss:${events[2].sequence}`, 30],
      [`terminal-loss:${events[3].sequence}`, 50],
    ]);
    const belief = positionedLosses(state, perspectiveEvents(scenario, state, events, 'belief', US));
    expect(belief.map(({ id, weight }) => [id, weight])).toEqual([
      [`loss:${events[1].sequence}`, 20],
      [`loss:${events[4].sequence}`, 1],
      [`loss:${events[6].sequence}`, 1],
      // co-f: 50 casualties - 20 resolved, unchanged by dropping the enemy's losses.
      [`terminal-loss:${events[2].sequence}`, 30],
    ]);
    const rings = recentReintegrations(perspectiveEvents(scenario, state, events, 'belief', US), 0);
    expect(rings).toEqual([events[7]]);
    expect(recentReintegrations(perspectiveEvents(scenario, state, events, 'belief', COALITION), 0))
      .toEqual([events[8]]);
  });
});

describe('D143 tooltip redaction and the ghost glyph', () => {
  function markers() {
    const { state, unit } = fixture();
    const reality = realityMarkers(state);
    const belief = beliefMarkers(scenario, state, US);
    const find = (list: PerspectiveMarker[], id: string) => list.find((marker) => marker.unit.id === id)!;
    return { state, unit, reality, belief, find };
  }

  it('classifies each marker by perspective', () => {
    const { reality, belief, find } = markers();
    expect(markerPerspective(scenario, find(reality, 'gall-band'))).toBe('reality');
    expect(markerPerspective(scenario, find(reality, 'co-f'))).toBe('reality');
    expect(markerPerspective(scenario, find(belief, 'co-f'))).toBe('friendly');
    expect(markerPerspective(scenario, find(belief, 'gall-band'))).toBe('spotted-enemy');
    expect(markerPerspective(scenario, find(belief, 'crazy-horse-band'))).toBe('ghost');
  });

  it('preserves Reality and friendly tooltips by reference', () => {
    const { state, unit } = markers();
    const friendly = buildUnitTooltip(scenario, state, unit('co-f'), undefined, US);
    expect(friendly.companyCommander).toBeDefined();
    expect(redactUnitTooltip(friendly, 'friendly')).toBe(friendly);
    const live = buildUnitTooltip(scenario, state, unit('gall-band'));
    expect(redactUnitTooltip(live, 'reality')).toBe(live);
  });

  it('hides only the order of a spotted enemy, including a pending contact', () => {
    const { state, unit } = markers();
    unit('gall-band').pursuit = {
      targetUnitId: 'co-f', lastRepathTick: 0, lastTargetPosition: { x: 0, y: 0 }, contactEmitted: true,
    };
    const content = buildUnitTooltip(scenario, state, unit('gall-band'), undefined, US);
    expect(content.order).toBe('Contact pending');
    const redacted = redactUnitTooltip(content, 'spotted-enemy');
    expect(redacted).toEqual({ ...content, order: UNKNOWN_FIELD });
    expect(redacted).not.toBe(content);
    expect(content.order).toBe('Contact pending');
  });

  it('replaces every live ghost field with Unknown and drops assignment and condition keys', () => {
    const { state, unit, belief, find } = markers();
    const enemy = unit('crazy-horse-band');
    enemy.endState = 'DESTROYED';
    enemy.strengthAvailable = 0;
    const ghost = find(belief, 'crazy-horse-band');
    const content = buildUnitTooltip(scenario, state, enemy, ghost.ghostLastSeenTick, ghost.beliefSideId);
    expect(content.condition).toBe('Destroyed · terminal position');
    // Even a full live tooltip (with assignment) must not leak through.
    const leaky = { ...content, companyCommander: 'Somebody', contingent: 'Somewhere' };
    for (const input of [content, leaky]) {
      const redacted = redactUnitTooltip(input, markerPerspective(scenario, ghost));
      expect(Object.keys(redacted).sort()).toEqual([
        'formation', 'morale', 'mounted', 'order', 'outcome', 'side', 'stale', 'strength', 'title',
      ]);
      expect(redacted).toEqual({
        title: content.title,
        side: content.side,
        stale: content.stale,
        strength: 'Unknown',
        formation: 'Unknown',
        mounted: 'Unknown',
        morale: 'Unknown',
        order: 'Unknown',
        outcome: 'Unknown',
      });
      expect(redacted).not.toHaveProperty('condition');
      expect(redacted).not.toHaveProperty('companyCommander');
      expect(redacted).not.toHaveProperty('contingent');
    }
    expect(content.stale).toMatch(/last seen/i);
  });

  it('keeps the ghost ring distinct from every glyph the regression graders classify', () => {
    expect(GHOST_MARKER).toEqual({ radius: 6, dash: [3, 2], lineWidth: 1.4, alpha: 0.4, ink: '#5b5446' });
    expect(['#ffda69', '#382e1d']).not.toContain(GHOST_MARKER.ink);
    expect(GHOST_MARKER.lineWidth).not.toBe(0.7);
    expect([5, 3.3]).not.toContain(GHOST_MARKER.radius);
  });

  it('hits a ghost ring out to its radius and yields to a nearby encounter beyond it', () => {
    const target: MarkerTarget = { glyph: 'ghost', x: 0, y: 0 };
    const dot = { engagementId: 'contact', x: 6, y: 0 };
    expect(mapHitsAt(dot, [target], [dot]).hover).toBe(target);
    expect(mapHitsAt({ x: 7, y: 0 }, [target], [dot]).hover).toBe(dot);
    // A terminal glyph of the same center would not be hit at the ring edge.
    const terminal: MarkerTarget = { glyph: 'terminal', x: 0, y: 0 };
    expect(mapHitsAt(dot, [terminal], [dot]).hover).toBe(dot);
  });
});

describe('D143 encounter pane scoping', () => {
  const reality = { engagementId: 'reality', x: 639, y: 300, hitBounds: { minimumX: 0, maximumX: 640 } };
  const belief = { engagementId: 'belief', x: 641, y: 300, hitBounds: { minimumX: 640, maximumX: 1280 } };

  // In each case the other pane's dot is the nearer one, so only the pane filter picks the answer.
  it.each([
    [639, 630, 640, 'reality'],
    [640, 639, 649, 'belief'],
    [641, 639, 649, 'belief'],
  ])('at x=%d only the encounter of that pane is hittable', (x, realityX, beliefX, expected) => {
    const hits = mapHitsAt({ x, y: 300 }, [], [{ ...reality, x: realityX }, { ...belief, x: beliefX }]);
    expect(hits.encounter?.engagementId).toBe(expected);
    expect(hits.hover?.engagementId).toBe(expected);
    expect(hits.press?.engagementId).toBe(expected);
  });

  it('never reaches a Reality-only contact from the seam or the Belief pane', () => {
    const realityOnly = { ...reality, engagementId: 'reality-only', x: 636 };
    expect(mapHitsAt({ x: 639, y: 300 }, [], [realityOnly]).encounter).toBe(realityOnly);
    expect(mapHitsAt({ x: 640, y: 300 }, [], [realityOnly]).encounter).toBeUndefined();
    expect(mapHitsAt({ x: 644, y: 300 }, [], [realityOnly]).encounter).toBeUndefined();
    const beliefOnly = { ...belief, engagementId: 'belief-only', x: 644 };
    expect(mapHitsAt({ x: 640, y: 300 }, [], [beliefOnly]).encounter).toBe(beliefOnly);
    expect(mapHitsAt({ x: 639, y: 300 }, [], [beliefOnly]).encounter).toBeUndefined();
  });

  it('keeps encounters without hitBounds hittable everywhere', () => {
    const global = { engagementId: 'global', x: 639, y: 300 };
    expect(mapHitsAt({ x: 645, y: 300 }, [], [global]).encounter).toBe(global);
    expect(mapHitsAt({ x: 640, y: 300 }, [], [global]).hover).toBe(global);
  });

  it('pane-scopes markers and encounters together', () => {
    const marker: MarkerTarget = { glyph: 'square', x: 636, y: 300, hitBounds: reality.hitBounds };
    const hits = mapHitsAt({ x: 641, y: 300 }, [marker], [reality, belief]);
    expect(hits.marker).toBeUndefined();
    expect(hits.encounter).toBe(belief);
    expect(hits.press).toBe(belief);
  });
});
