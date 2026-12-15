import type { Scenario, Unit } from '../../src/schema/scenario-schema';

// Display-only roster for the four companies without a scenario leader ID.
// docs/research/little-bighorn-research.md §A and NPS Historical Handbook, Appendix I
// https://npshistory.com/handbooks/historical/1b/hh1m.htm
// Thomas Custer was C's captain but served on staff during the battle.
// https://www.nps.gov/libi/learn/historyculture/capt-tom-custer.htm
const roster = new Map([
  ['co-c', 'Capt. Thomas Custer'],
  ['co-e', '1Lt Algernon Smith'],
  ['co-g', '1Lt Donald McIntosh'],
  ['co-k', '1Lt Edward Godfrey'],
]);

// The division orders in the applied scenario specify the assignments by
// recipient. All four have the same issuer, including the pack escort.
const divisionOrders = new Map([
  ['reno-advance', 'Reno'],
  ['benteen-oblique', 'Benteen'],
  ['custer-bluff-route', 'Custer'],
  ['packs-follow', 'Packs'],
]);

function scenarioContingent(scenario: Scenario, unitId: string): string {
  let assignment: string | undefined;
  for (const order of scenario.orders) {
    if (!order.recipientUnitIds.includes(unitId)) continue;
    // v-c-company-split adds the detachment only to Yates's wing of
    // Custer's contingent. The variant names no detachment commander.
    const contingent = unitId === 'co-c-det' &&
      (order.id === 'yates-ford-b-probe' || order.id === 'wing-consolidate')
      ? 'Custer'
      : divisionOrders.get(order.id);
    if (!contingent) continue;
    if (assignment && assignment !== contingent) return 'Unknown';
    assignment = contingent;
  }
  return assignment ?? 'Unknown';
}

/** Fixed scenario roster and assignment, independent of observer and runtime leader status. */
export function companyIdentity(scenario: Scenario, unit: Unit) {
  if (unit.kind !== 'CAVALRY_COMPANY' || unit.sideId !== 'us-7th-cavalry' ||
      scenario.meta.id !== 'little-bighorn-1876') return undefined;

  const commander = unit.commandingLeaderId === undefined
    ? roster.get(unit.id)
    : scenario.leaders.find((leader) =>
      leader.id === unit.commandingLeaderId && leader.sideId === unit.sideId)?.name;
  return {
    companyCommander: commander || 'Unknown',
    contingent: scenarioContingent(scenario, unit.id),
  };
}
