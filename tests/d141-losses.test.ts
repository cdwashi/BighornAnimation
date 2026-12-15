import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { buildLossSummary } from '../app/lib/combat-ui.js';
import { DEFAULT_SEED } from '../app/lib/variants-panel.js';
import scenarioData from '../data/scenarios/little-bighorn-1876/scenario.json';
import { createSim } from '../engine/src/index.js';
import type { SimState } from '../engine/src/state.js';
import type { Scenario } from '../src/schema/scenario-schema.js';
import { TerrainMovementLoader } from '../src/terrain/movement-loader.js';

function checkLosses(scenario: Scenario, state: SimState) {
  const summary = buildLossSummary(scenario, state);
  const rows = summary.units;
  expect(rows).toHaveLength(state.units.filter((unit) => unit.casualties > 0).length);
  for (const unit of state.units) {
    const source = scenario.units[unit.unitIndex];
    expect(unit.killed + unit.wounded).toBe(unit.casualties);
    expect(unit.strengthTotal - unit.strengthCurrent).toBe(unit.casualties);
    const row = rows.find((item) => item.unitId === unit.id);
    if (!unit.casualties) expect(row).toBeUndefined();
    else expect(row).toEqual({
      unitId: source.id, unitName: source.name, sideId: source.sideId,
      losses: unit.casualties, killed: unit.killed, wounded: unit.wounded,
    });
  }
  expect(rows).toEqual([...rows].sort((a, b) => a.sideId.localeCompare(b.sideId) ||
    b.losses - a.losses || a.unitName.localeCompare(b.unitName)));
  expect(summary.sides).toEqual(scenario.sides.map((side) => {
    const members = state.units.filter((unit) => scenario.units[unit.unitIndex].sideId === side.id);
    const killed = members.reduce((n, unit) => n + unit.killed, 0);
    const wounded = members.reduce((n, unit) => n + unit.wounded, 0);
    return { sideId: side.id, sideName: side.name, losses: killed + wounded, killed, wounded };
  }));
  expect(summary.total).toBe(state.units.reduce((n, unit) => n + unit.casualties, 0));
  return summary;
}

describe('D141 live losses', () => {
  it.each([
    { name: 'baseline', variants: [] },
    { name: 'split Company C', variants: ['v-c-company-split'] },
  ])('conserves $name losses through destruction, reclassification and seeks', async ({ variants }) => {
    const terrain = await TerrainMovementLoader.fromDirectory(
      join(process.cwd(), 'data', 'terrain', 'little-bighorn-1876'),
    );
    const sim = createSim(scenarioData as unknown as Scenario, { terrain, seed: DEFAULT_SEED, variants });
    const { scenario } = sim;
    const opening = checkLosses(scenario, sim.state());
    expect(opening.total).toBe(0);
    const end = sim.run(2160);
    const final = checkLosses(scenario, end);
    expect(final.units.some((row) => row.unitId === 'co-c-det')).toBe(variants.length > 0);
    expect(end.units.some((unit) => unit.endState === 'DESTROYED' && unit.wounded > 0)).toBe(true);

    const log = sim.events();
    // A repeated event stream must never inflate current counts.
    expect(buildLossSummary(scenario, end, [...log, ...log])).toEqual(final);
    const save = sim.save();
    save.keyframes = save.keyframes?.filter((frame) => frame.tick !== 0);
    function seek(targetTick: number) {
      const state = sim.load(save, { useKeyframes: true, targetTick });
      const summary = checkLosses(scenario, state);
      expect(buildLossSummary(scenario, state, log)).toEqual(summary);
      return summary;
    }

    const terminal = log.find((event) => event.outcome === 'annihilation' &&
      event.convertedWounded && event.terminalConverted);
    expect(terminal).toBeDefined();
    const destroyed = seek(terminal!.tick).units.find((row) => row.unitId === terminal!.targetUnitId);
    expect(destroyed).toMatchObject({ killed: destroyed!.losses, wounded: 0 });

    const conversion = log.find((event) => event.outcome === 'break' && event.convertedWounded);
    expect(conversion).toBeDefined();
    const after = seek(conversion!.tick).units.find((row) => row.unitId === conversion!.targetUnitId)!;
    const before = seek(conversion!.tick - 1).units.find((row) => row.unitId === conversion!.targetUnitId)!;
    expect(before.wounded).toBe(conversion!.convertedWounded);
    expect(after.killed).toBeGreaterThanOrEqual(before.killed + before.wounded);
    expect(seek(0)).toEqual(opening);
    expect(seek(end.tick)).toEqual(final);
  }, 60_000);
});
