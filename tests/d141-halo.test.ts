import { describe, expect, it } from 'vitest';

import scenario from '../data/scenarios/little-bighorn-1876/scenario.json';
import { STATE_LEGEND } from '../app/lib/legend-data.js';
import { fanOutMarkerProjections } from '../app/lib/map-interactions.js';
import { observerHaloPoint } from '../app/lib/pov-controls.js';

const custer = scenario.leaders.find(({ id }) => id === 'custer')!;
const reno = scenario.leaders.find(({ id }) => id === 'reno')!;
const gall = scenario.leaders.find(({ id }) => id === 'gall')!;
const leaders = [custer, reno, gall].map(({ id }) => ({ id, alive: true }));
const projections = [
  { id: 'co-f', point: { x: 100, y: 200 } },
  { id: 'co-a', point: { x: 100, y: 200 } },
  { id: 'gall-band', point: { x: 400, y: 300 } },
];
const markers = new Map(projections.map(({ id }) => [id, { unit: { id }, ghosted: false }]));
const layout = fanOutMarkerProjections(projections);

describe('D141 observer location halo', () => {
  it('follows the selected attachment across leaders, sides and scenario changes', () => {
    const [a, f, band] = layout;
    expect(f.displayPoint).not.toEqual(f.point);
    expect(observerHaloPoint(custer, leaders, markers, layout)).toEqual(f.displayPoint);
    expect(observerHaloPoint(reno, leaders, markers, layout)).toEqual(a.displayPoint);
    expect(observerHaloPoint(gall, leaders, markers, layout)).toEqual(band.displayPoint);
    const reassigned = { ...custer, attachedToUnitId: 'co-a' };
    expect(observerHaloPoint(reassigned, leaders, markers, layout)).toEqual(a.displayPoint);
  });

  it('uses each pane’s current fan-out without changing the recorded position', () => {
    const reality = fanOutMarkerProjections([
      ...projections.slice(0, 2),
      { id: 'gall-band', point: projections[0].point },
    ]);
    const friendly = projections.slice(0, 2);
    const belief = fanOutMarkerProjections(friendly);
    const visible = new Map(friendly.map(({ id }) => [id, markers.get(id)!]));
    const left = observerHaloPoint(custer, leaders, markers, reality);
    const right = observerHaloPoint(custer, leaders, visible, belief);
    expect(left).toEqual(reality[1].displayPoint);
    expect(right).toEqual(belief[1].displayPoint);
    expect(left).not.toEqual(right);
    expect(projections[0].point).toEqual({ x: 100, y: 200 });
  });

  it('clears on deselection, missing runtime or death and returns on rewind', () => {
    const dead = { id: custer.id, alive: false, killedTick: 1, position: projections[0].point };
    expect(observerHaloPoint(undefined, leaders, markers, layout)).toBeUndefined();
    expect(observerHaloPoint(custer, undefined, markers, layout)).toBeUndefined();
    expect(observerHaloPoint(custer, leaders.slice(1), markers, layout)).toBeUndefined();
    expect(observerHaloPoint(custer, [dead, ...leaders.slice(1)], markers, layout)).toBeUndefined();
    expect(observerHaloPoint(custer, leaders, markers, layout)).toEqual(layout[1].displayPoint);
  });

  it('requires both the visible marker and its placement in the current pane', () => {
    expect(observerHaloPoint(custer, leaders, new Map(), layout)).toBeUndefined();
    expect(observerHaloPoint(custer, leaders, markers, [])).toBeUndefined();
  });

  it.each([
    { reason: 'ghost', unit: { id: 'co-f' }, ghosted: true },
    { reason: 'terminal', unit: { id: 'co-f', endState: 'DESTROYED' as const }, ghosted: false },
    { reason: 'withdrawn', unit: { id: 'co-f', withdrawnOffField: true }, ghosted: false },
  ])('suppresses the halo on a $reason marker', (marker) => {
    expect(observerHaloPoint(custer, leaders, new Map([['co-f', marker]]), layout)).toBeUndefined();
  });

  it('identifies the observer in the legend', () => {
    expect(STATE_LEGEND.find(({ symbol }) => symbol === 'halo')?.detail).toMatch(/observer/);
  });
});
