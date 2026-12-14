import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  buildDecisionIndex,
  buildEngagementIndex,
  buildObservationIndex,
  formatIndexClock,
} from '../app/lib/decision-index.js';
import { DEFAULT_SEED } from '../app/lib/variants-panel.js';
import scenarioData from '../data/scenarios/little-bighorn-1876/scenario.json';
import type { SimEvent } from '../engine/src/events.js';
import { createSim } from '../engine/src/index.js';
import { applyVariants } from '../src/scenario/apply-variants.js';
import type { Scenario } from '../src/schema/scenario-schema.js';
import { TerrainMovementLoader } from '../src/terrain/movement-loader.js';

const scenario = scenarioData as unknown as Scenario;

describe('D140 event navigation', () => {
  it('preserves the 26 + 3 default decisions and indexes each engagement once', async () => {
    const terrain = await TerrainMovementLoader.fromDirectory(
      join(process.cwd(), 'data', 'terrain', 'little-bighorn-1876'),
    );
    const sim = createSim(scenario, { terrain, seed: DEFAULT_SEED });
    sim.run(2160);
    const events = sim.events();
    const decisions = buildDecisionIndex(sim.scenario, events);
    expect(decisions).toHaveLength(29);
    expect(decisions.filter((row) => row.kind === 'order')).toHaveLength(26);
    expect(decisions.filter((row) => row.kind === 'emergent').map((row) => row.id))
      .toEqual(events.filter((event) => event.type === 'camp-defense-activated')
        .map((event) => `camp:${event.sequence}`));
    const ticks = decisions.map((row) => row.tick);
    expect(ticks).toEqual([...ticks].sort((a, b) => a - b));

    const states = events.filter((event) => event.type === 'engagement-state');
    const engagements = buildEngagementIndex(sim.scenario, events);
    expect(engagements.length).toBeGreaterThan(0);
    expect(engagements.length).toBeLessThan(states.length);
    expect(engagements).toHaveLength(new Set(states.map((event) => event.engagementId)).size);
    expect(buildEngagementIndex(sim.scenario, [...events].reverse())).toEqual(engagements);
  }, 60_000);

  it('keeps tied orders in source order, then camp activations and deaths in sequence', () => {
    const camp: SimEvent = {
      type: 'camp-defense-activated', sequence: 10, tick: 1110, unitId: 'oglala-pool',
    };
    const death: SimEvent = {
      type: 'leader-killed', sequence: 3, tick: 1110, unitId: 'co-a', leaderId: 'reno',
    };
    const rows = buildDecisionIndex(scenario, [
      camp, death, { ...camp, sequence: 2, unitId: 'gall-band' },
      { ...death, sequence: 4, leaderId: undefined },
    ]).filter((row) => row.tick === 1110);
    expect(rows.map((row) => row.id)).toEqual([
      'order:reno-advance', 'order:custer-bluff-route', 'order:packs-follow',
      'camp:2', 'leader-death:3', 'camp:10',
    ]);
    expect(rows[3].issuerLeaderId).toBe('gall');
    expect(rows[4]).toMatchObject({
      issuerLeaderId: 'reno', label: 'Leader killed · Maj. Marcus Reno', recipients: ['co-a'],
    });
    expect(rows[5].issuerLeaderId).toBeUndefined();
  });

  it('uses the applied orders, issuer, recipients and split unit without altering baseline', () => {
    const applied = applyVariants(scenario, [
      'v-c-company-split', 'v-weir-ordered', 'v-reno-holds-timber', 'v-mtc-crossing',
    ]);
    const rows = buildDecisionIndex(applied, []);
    expect(rows).toHaveLength(25);
    expect(rows.find((row) => row.orderId === 'reno-hold-timber')).toMatchObject({
      tick: 1500, wallClock: '15:30',
    });
    expect(rows.some((row) => row.orderId === 'reno-mount' || row.orderId === 'reno-retreat'))
      .toBe(false);
    expect(rows.find((row) => row.orderId === 'weir-advance')?.issuerLeaderId).toBe('reno');
    expect(rows.find((row) => row.orderId === 'yates-ford-b-probe')).toMatchObject({
      recipients: ['co-e', 'co-f', 'co-c-det'], label: 'charge · yates ford b probe',
    });
    expect(buildEngagementIndex(applied, [{
      type: 'engagement-state', sequence: 1, tick: 1561, unitId: 'co-c-det',
      targetUnitId: 'gall-band', engagementId: 'co-c-det\0gall-band', engagementState: 'APPROACH',
    }])[0].label).toBe('Company C detachment vs. Gall band');
    expect(buildDecisionIndex(scenario, []).find((row) => row.orderId === 'yates-ford-b-probe'))
      .toMatchObject({ recipients: ['co-e', 'co-f'], label: 'screen · yates ford b probe' });
  });

  it('uses the earliest tick and sequence per engagement, including subminute starts', () => {
    const start: SimEvent = {
      type: 'engagement-state', sequence: 3, tick: 1441, unitId: 'co-a',
      targetUnitId: 'gall-band', engagementId: 'co-a\0gall-band', engagementState: 'APPROACH',
    };
    const rows = buildEngagementIndex(scenario, Object.freeze([
      { ...start, sequence: 12, tick: 1442, engagementState: 'DISENGAGE' },
      { ...start, sequence: 4, engagementState: 'FIREFIGHT' },
      start,
      { ...start, sequence: 2, unitId: 'co-g', engagementId: 'co-g\0gall-band' },
      { ...start, sequence: 1, type: 'move-started' as const, engagementId: 'unrelated' },
    ]));
    expect(rows.map((row) => row.id)).toEqual([
      'engagement:co-g%00gall-band', 'engagement:co-a%00gall-band',
    ]);
    expect(rows[1]).toMatchObject({
      tick: 1441, wallClock: '15:00:30', detail: 'First state · APPROACH',
      label: 'Company A vs. Gall band',
    });
    expect(formatIndexClock(scenario, 1442)).toBe('15:01');
  });

  it('lists historical outcomes in time and source order, excluding only Crow’s Nest', () => {
    const rows = buildObservationIndex(scenario);
    expect(rows.map((row) => row.id)).toEqual([
      'observation:obs-warriors-divide-column',
      'observation:obs-reno-village-hunkpapa',
      'observation:obs-reno-village-oglala',
      'observation:obs-reno-village-minneconjou',
      'observation:obs-reno-village-sans-arc',
      'observation:obs-reno-village-mixed-north',
      'observation:obs-reno-village-cheyenne',
      'observation:obs-village-reno-advance',
      'observation:obs-custer-weir-village',
      'observation:obs-cheyenne-custer-column',
      'observation:obs-reno-hill-volleys',
      'observation:obs-weir-custer-field',
    ]);
    expect(rows.every((row) => row.detail.startsWith('Historical'))).toBe(true);
    expect(rows[0].detail).toBe('Historical · seen');
    expect(rows[7].detail).toBe('Historical · seen · Hunkpapa camp');
    expect(rows[10]).toMatchObject({
      tick: 1600, wallClock: '16:20', label: 'Custer fight',
      detail: 'Historical · not seen · Maj. Marcus Reno',
    });
  });
});
