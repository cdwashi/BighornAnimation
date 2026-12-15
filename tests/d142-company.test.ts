import { describe, expect, it } from 'vitest';

import { buildUnitTooltip, type UnitTooltipContent } from '../app/lib/map-interactions.js';
import scenarioData from '../data/scenarios/little-bighorn-1876/scenario.json';
import { initializeState } from '../engine/src/state.js';
import { applyVariants } from '../src/scenario/apply-variants.js';
import type { Scenario } from '../src/schema/scenario-schema.js';

const baseline = scenarioData as unknown as Scenario;

function opening(scenario: Scenario) {
  const unused = (): never => { throw new Error('Unexpected terrain query'); };
  const state = initializeState(scenario, {
    toLocal: (lat, lon) => [lon, lat],
    gridForPath: unused,
    movementAtMeters: unused,
    elevationAtMeters: unused,
  }, 0);
  const unit = (id: string) => state.units.find((item) => item.id === id)!;
  const hover = (id: string, lastSeen?: number, beliefSideId?: string) =>
    buildUnitTooltip(scenario, state, unit(id), lastSeen, beliefSideId);
  return { state, unit, hover };
}

function expectNoAssignment(tooltip: UnitTooltipContent) {
  expect(tooltip).not.toHaveProperty('companyCommander');
  expect(tooltip).not.toHaveProperty('contingent');
}

describe('D142 company roster and scenario assignment', () => {
  const { hover } = opening(baseline);

  it.each([
    ['co-a', 'Capt. Myles Moylan', 'Reno'],
    ['co-b', 'Capt. Thomas McDougall', 'Packs'],
    ['co-c', 'Capt. Thomas Custer', 'Custer'],
    ['co-d', 'Capt. Thomas Weir', 'Benteen'],
    ['co-e', '1Lt Algernon Smith', 'Custer'],
    ['co-f', 'Capt. George Yates', 'Custer'],
    ['co-g', '1Lt Donald McIntosh', 'Reno'],
    ['co-h', 'Capt. Frederick Benteen', 'Benteen'],
    ['co-i', 'Capt. Myles Keogh', 'Custer'],
    ['co-k', '1Lt Edward Godfrey', 'Benteen'],
    ['co-l', '1Lt James Calhoun', 'Custer'],
    ['co-m', 'Capt. Thomas French', 'Reno'],
  ])('identifies %s in Reality and friendly Belief', (id, companyCommander, contingent) => {
    const expected = { companyCommander, contingent };
    expect(hover(id)).toMatchObject(expected);
    expect(hover(id, undefined, 'us-7th-cavalry')).toMatchObject(expected);
  });

  it('keeps the split C detachment in Custer’s contingent without borrowing a commander', () => {
    const split = applyVariants(baseline, ['v-c-company-split', 'v-mtc-crossing']);
    const { hover } = opening(split);
    expect(hover('co-c')).toMatchObject({ companyCommander: 'Capt. Thomas Custer', contingent: 'Custer' });
    expect(hover('co-c-det')).toMatchObject({ companyCommander: 'Unknown', contingent: 'Custer' });
    expect(baseline.units.some(({ id }) => id === 'co-c-det')).toBe(false);
  });

  it('uses the applied recipients even when the issuer and active order are unrelated', () => {
    const scenario = applyVariants(baseline, ['v-weir-ordered']);
    const reno = scenario.orders.find(({ id }) => id === 'reno-advance')!;
    const benteen = scenario.orders.find(({ id }) => id === 'benteen-oblique')!;
    const { unit, hover } = opening(scenario);
    unit('co-d').activeOrderId = 'weir-advance';
    expect(hover('co-d').contingent).toBe('Benteen');
    benteen.recipientUnitIds = benteen.recipientUnitIds.filter((id) => id !== 'co-d');
    expect(hover('co-d').contingent).toBe('Unknown');
    reno.recipientUnitIds.push('co-d');
    expect(hover('co-d').contingent).toBe('Reno');
    benteen.recipientUnitIds.push('co-d');
    expect(hover('co-d').contingent).toBe('Unknown');
  });

  it('takes the explicit commander over a roster fallback or attached observer', () => {
    const scenario = applyVariants(baseline, []);
    const company = scenario.units.find(({ id }) => id === 'co-e')!;
    scenario.leaders.find(({ id }) => id === 'custer')!.attachedToUnitId = company.id;
    const { hover } = opening(scenario);
    expect(hover(company.id).companyCommander).toBe('1Lt Algernon Smith');
    company.commandingLeaderId = 'yates';
    expect(hover(company.id).companyCommander).toBe('Capt. George Yates');
    company.commandingLeaderId = 'missing';
    expect(hover(company.id).companyCommander).toBe('Unknown');
    company.commandingLeaderId = 'gall';
    expect(hover(company.id).companyCommander).toBe('Unknown');
  });

  it('keeps the assignment independent of runtime survival and observer placement', () => {
    const { state, unit, hover } = opening(baseline);
    state.leaders.find(({ id }) => id === 'yates')!.alive = false;
    unit('co-f').endState = 'DESTROYED';
    expect(hover('co-f')).toMatchObject({
      companyCommander: 'Capt. George Yates', contingent: 'Custer',
      condition: 'Destroyed · terminal position',
    });
  });

  it('omits both fields on non-companies and unrelated scenarios', () => {
    for (const unit of baseline.units) {
      if (unit.kind !== 'CAVALRY_COMPANY') expectNoAssignment(hover(unit.id));
    }
    const other = applyVariants(baseline, []);
    other.meta.id = 'another-battle';
    expectNoAssignment(opening(other).hover('co-c'));
  });

  it('omits both fields for fresh enemy contacts and ghosts, even at tick zero', () => {
    const enemy = 'lakota-cheyenne-coalition';
    expectNoAssignment(hover('co-f', undefined, enemy));
    expectNoAssignment(hover('co-c', 0));
    const ghost = hover('co-f', 1520, enemy);
    expectNoAssignment(ghost);
    expect(ghost.stale).toBe('Last seen 15:40 at this position — knowledge may be stale.');
  });
});
