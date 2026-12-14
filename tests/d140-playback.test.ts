import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import { buildLossSummary } from '../app/lib/combat-ui.js';
import { buildDecisionIndex, formatIndexClock } from '../app/lib/decision-index.js';
import { PlaybackSession, type PlaybackRun } from '../app/lib/playback-session.js';
import type { WorkerRequest, WorkerResponse } from '../app/lib/sim-messages.js';
import { baselineSimulationSelection } from '../app/lib/variants-panel.js';
import scenarioData from '../data/scenarios/little-bighorn-1876/scenario.json';
import { createSim } from '../engine/src/index.js';
import { hashState } from '../engine/src/serialize.js';
import type { SimState } from '../engine/src/state.js';
import type { Scenario } from '../src/schema/scenario-schema.js';
import type { TerrainMovementLoader } from '../src/terrain/movement-loader.js';

const baseline = baselineSimulationSelection();
const variant = { ...baseline, variantIds: ['v-c-company-split', 'v-reno-holds-timber'] };
const stateAt = (tick: number) => ({ tick } as SimState);
const ready = (runId: number, tick: number): PlaybackRun => ({
  type: 'ready', runId, state: stateAt(tick), scenario: scenarioData as unknown as Scenario,
  events: [], spottingEvents: [], runMilliseconds: 0,
});
const viewshedAt = (runId: number, tick: number, leaderId = 'reno'): WorkerResponse => ({
  type: 'viewshed', runId, leaderId, tick,
  width: 1, height: 1, values: new Uint8ClampedArray(1), milliseconds: 0,
});

describe('D140 playback session', () => {
  it('rejects every kind of stale reply during loading and after reset at the same tick', () => {
    const session = new PlaybackSession();
    const first = session.begin(baseline, 1521);
    expect(session.accept(ready(first.runId, first.tick))).toBe(true);
    const second = session.begin(variant);
    const reset = session.begin(baseline);
    expect(reset.tick).toBe(1521);
    expect(session.current).toBeUndefined();
    expect(session.move('seek', 1)).toBeUndefined();
    expect(session.move('advance', 1522)).toBeUndefined();
    const stale: WorkerResponse[] = [
      ready(second.runId, second.tick),
      { type: 'state', runId: first.runId, requestId: 1, state: stateAt(1522) },
      { type: 'error', runId: second.runId, message: 'obsolete' },
      { type: 'error', runId: first.runId, requestId: 1, message: 'obsolete move' },
      viewshedAt(first.runId, 1521),
    ];
    for (const message of stale) expect(session.accept(message)).toBe(false);
    const current = ready(reset.runId, reset.tick);
    expect(session.accept(current)).toBe(true);
    const advance = session.move('advance', 1522)!;
    for (const message of stale) expect(session.accept(message)).toBe(false);
    expect(session.accept({
      type: 'error', runId: first.runId, requestId: advance.requestId, message: 'cross-run same id',
    })).toBe(false);
    expect(session.current).toBe(current);
    expect(session.accept({
      type: 'state', runId: reset.runId, requestId: advance.requestId, state: stateAt(1522),
    })).toBe(true);
    expect(session.accept(current)).toBe(false);
    expect(session.begin(variant).tick).toBe(1522);
  });

  it('lets precise jumps supersede advances and retains a pending jump on rapid reruns', () => {
    const session = new PlaybackSession();
    const { runId } = session.begin(baseline, 0);
    session.accept(ready(runId, 0));
    const advance = session.move('advance', 4)!;
    expect(advance).toEqual({ type: 'advance', tick: 4, runId, requestId: 1 });
    expect(session.move('advance', 8)).toBeUndefined();
    const seek = session.move('seek', 1599)!;
    expect(seek).toEqual({ type: 'seek', tick: 1599, runId, requestId: 2 });
    expect(session.accept({ type: 'state', runId, requestId: advance.requestId, state: stateAt(4) })).toBe(false);
    expect(session.accept({ type: 'state', runId, requestId: seek.requestId, state: stateAt(1599) })).toBe(true);
    expect(session.current?.state.tick).toBe(1599);
    session.move('seek', 1);
    expect(session.begin(variant).tick).toBe(1);
    expect(session.begin({ ...baseline, seed: baseline.seed + 1 }).tick).toBe(1);
  });

  it('ignores superseded advance and seek errors without dropping a newer seek', () => {
    const session = new PlaybackSession();
    const { runId } = session.begin(baseline, 1521);
    expect(session.accept(ready(runId, 1521))).toBe(true);
    const advance = session.move('advance', 1525)!;
    const firstSeek = session.move('seek', 1550)!;
    const latestSeek = session.move('seek', 1599)!;

    expect(session.accept({
      type: 'error', runId, requestId: advance.requestId, message: 'stale advance failed',
    })).toBe(false);
    expect(session.accept({
      type: 'error', runId, requestId: firstSeek.requestId, message: 'stale seek failed',
    })).toBe(false);
    expect(session.move('advance', 1529)).toBeUndefined();
    expect(session.accept(viewshedAt(runId, 1521))).toBe(false);

    expect(session.accept({
      type: 'state', runId, requestId: latestSeek.requestId, state: stateAt(1599),
    })).toBe(true);
    expect(session.current?.state.tick).toBe(1599);
    expect(session.accept(viewshedAt(runId, 1599))).toBe(true);
  });

  it('surfaces unrelated viewshed failures without dropping an in-flight move', () => {
    const session = new PlaybackSession();
    const { runId } = session.begin(baseline, 1521);
    expect(session.accept(ready(runId, 1521))).toBe(true);
    const seek = session.move('seek', 1599)!;

    expect(session.accept({
      type: 'error', runId, message: 'Unknown leader missing',
    })).toBe(true);
    expect(session.move('advance', 1525)).toBeUndefined();
    expect(session.accept(viewshedAt(runId, 1521))).toBe(false);

    expect(session.accept({
      type: 'state', runId, requestId: seek.requestId, state: stateAt(1599),
    })).toBe(true);
    expect(session.current?.state.tick).toBe(1599);
    expect(session.move('advance', 1603)).toMatchObject({ type: 'advance', runId, tick: 1603 });
  });

  it('recovers from init and matching move failures and restores the prior clock on failed seeks', () => {
    const session = new PlaybackSession();
    const init = session.begin(baseline, 1521);
    expect(session.accept({ type: 'error', runId: init.runId, message: 'terrain load failed' })).toBe(true);
    expect(session.accept({
      type: 'error', runId: init.runId, requestId: 99, message: 'stray move error during init',
    })).toBe(false);
    const retry = session.begin(baseline);
    expect(retry.tick).toBe(1521);
    expect(session.accept(ready(retry.runId, 1521))).toBe(true);

    const failedSeek = session.move('seek', 1599)!;
    expect(session.accept(viewshedAt(retry.runId, 1521))).toBe(false);
    expect(session.accept({
      type: 'error', runId: retry.runId, requestId: failedSeek.requestId, message: 'seek failed',
    })).toBe(true);
    expect(session.current?.state.tick).toBe(1521);
    expect(session.accept(viewshedAt(retry.runId, 1521))).toBe(true);
    expect(session.accept({
      type: 'state', runId: retry.runId, requestId: failedSeek.requestId, state: stateAt(1599),
    })).toBe(false);
    expect(session.accept({
      type: 'error', runId: retry.runId, requestId: failedSeek.requestId, message: 'duplicate error',
    })).toBe(false);

    const failedAdvance = session.move('advance', 1525)!;
    expect(failedAdvance.requestId).toBeGreaterThan(failedSeek.requestId);
    expect(session.accept({
      type: 'error', runId: retry.runId, requestId: failedAdvance.requestId, message: 'advance failed',
    })).toBe(true);
    const recovered = session.move('advance', 1525)!;
    expect(recovered.requestId).toBeGreaterThan(failedAdvance.requestId);
    expect(session.accept({
      type: 'state', runId: retry.runId, requestId: recovered.requestId, state: stateAt(1525),
    })).toBe(true);
    expect(session.current?.state.tick).toBe(1525);

    const secondFailedSeek = session.move('seek', 1700)!;
    expect(session.accept({
      type: 'error', runId: retry.runId, requestId: secondFailedSeek.requestId, message: 'seek 1700 failed',
    })).toBe(true);
    expect(session.begin(variant).tick).toBe(1525);
  });

  it('correlates repeated moves to the same tick by request identity', () => {
    const session = new PlaybackSession();
    const { runId } = session.begin(baseline, 1521);
    expect(session.accept(ready(runId, 1521))).toBe(true);

    const first = session.move('seek', 1599)!;
    const second = session.move('seek', 1599)!;
    expect(second.requestId).not.toBe(first.requestId);
    expect(session.accept({
      type: 'error', runId, requestId: first.requestId, message: 'first failed',
    })).toBe(false);
    expect(session.accept({
      type: 'state', runId, requestId: first.requestId, state: stateAt(1599),
    })).toBe(false);
    expect(session.move('advance', 1603)).toBeUndefined();
    expect(session.accept({
      type: 'state', runId, requestId: second.requestId, state: stateAt(1599),
    })).toBe(true);
    expect(session.current?.state.tick).toBe(1599);

    const advance = session.move('advance', 1603)!;
    const sameTickSeek = session.move('seek', 1603)!;
    expect(sameTickSeek.requestId).not.toBe(advance.requestId);
    expect(session.accept({
      type: 'error', runId, requestId: advance.requestId, message: 'stale advance',
    })).toBe(false);
    expect(session.accept({
      type: 'state', runId, requestId: advance.requestId, state: stateAt(1603),
    })).toBe(false);
    expect(session.accept({
      type: 'error', runId, requestId: sameTickSeek.requestId, message: 'matching seek failed',
    })).toBe(true);
    expect(session.current?.state.tick).toBe(1599);
    expect(session.begin(variant).tick).toBe(1599);
  });

  async function withWorker(check: (
    scope: { onmessage: (event: { data: WorkerRequest }) => void },
    replies: WorkerResponse[],
    terrain: TerrainMovementLoader,
  ) => Promise<void>) {
    vi.resetModules();
    const { TerrainMovementLoader } = await import('../src/terrain/movement-loader.js');
    const terrain = await TerrainMovementLoader.fromDirectory(
      join(process.cwd(), 'data', 'terrain', 'little-bighorn-1876'),
    );
    const replies: WorkerResponse[] = [];
    const scope = {
      location: { origin: 'https://example.test' },
      postMessage: (reply: WorkerResponse) => replies.push(structuredClone(reply)),
      onmessage: undefined as ((event: { data: WorkerRequest }) => void) | undefined,
    };
    vi.stubGlobal('self', scope);
    const loader = vi.spyOn(TerrainMovementLoader, 'fromUrl').mockResolvedValue(terrain);
    try {
      await import('../app/sim-worker.js');
      await check({ onmessage: scope.onmessage! }, replies, terrain);
    } finally {
      loader.mockRestore();
      vi.unstubAllGlobals();
    }
  }

  it.each([
    { name: 'baseline', variantIds: [] },
    { name: 'split', variantIds: ['v-c-company-split'] },
  ])('matches direct $name simulation across opening playback', async ({ variantIds }) => {
    await withWorker(async (scope, replies, terrain) => {
      const seed = 18760600;
      const runId = 1;
      let requestId = 0;
      const direct = createSim(scenarioData as unknown as Scenario, { seed, terrain, variants: variantIds });
      const hashes = Array.from({ length: 12 }, (_, tick) => hashState(direct.run(tick)));
      function checkState(type: 'init' | 'advance' | 'seek', tick: number, expectedRequestId?: number) {
        expect(replies).toHaveLength(1);
        const reply = replies.shift()!;
        if (reply.type === 'error') throw new Error(reply.message);
        expect(reply.runId).toBe(runId);
        expect(reply.type).toBe(type === 'init' ? 'ready' : 'state');
        if (reply.type === 'state') expect(reply.requestId).toBe(expectedRequestId);
        if (!('state' in reply)) throw new Error('Expected worker state');
        expect(reply.state.tick).toBe(tick);
        expect(hashState(reply.state), `${type} tick ${tick}`).toBe(hashes[tick]);
      }
      function move(type: 'advance' | 'seek', tick: number) {
        const id = ++requestId;
        scope.onmessage({ data: { type, runId, requestId: id, tick } });
        checkState(type, tick, id);
      }
      scope.onmessage({ data: { type: 'init', runId, tick: 0, seed, variantIds } });
      await Promise.resolve();
      checkState('init', 0);
      for (const tick of [4, 8, 10]) move('advance', tick);
      for (let tick = 0; tick <= 11; tick++) move('seek', tick);
      for (const tick of [10, 9, 4, 0]) move('seek', tick);
      for (const tick of [4, 8, 10]) move('advance', tick);
    });
  }, 60_000);

  it('uses a matching ready scenario for the split roster, replaced orders and worker seeks', async () => {
    await withWorker(async (scope, replies) => {
      const session = new PlaybackSession();
      const old = session.begin(baseline, 1521);
      const next = session.begin(variant);
      // Both requests start before the shared terrain promise resolves.
      scope.onmessage({ data: old });
      scope.onmessage({ data: next });
      await Promise.resolve();
      expect(replies).toHaveLength(1);
      const reply = replies[0];
      if (reply.type !== 'ready') throw new Error(JSON.stringify(reply));
      expect(session.accept(reply)).toBe(true);
      expect(reply.runId).toBe(next.runId);
      expect(formatIndexClock(reply.scenario, reply.state.tick)).toBe('15:40:30');
      const detachment = reply.state.units.find((unit) => unit.id === 'co-c-det');
      expect(detachment).toBeDefined();
      expect(reply.scenario.units[detachment!.unitIndex].id).toBe('co-c-det');
      expect(() => buildLossSummary(reply.scenario, reply.state, reply.events)).not.toThrow();
      const orders = buildDecisionIndex(reply.scenario, reply.events).map((entry) => entry.orderId);
      expect(orders).toContain('reno-hold-timber');
      expect(orders).not.toContain('reno-mount');
      expect(orders).not.toContain('reno-retreat');

      scope.onmessage({ data: { type: 'seek', runId: old.runId, requestId: 99, tick: 20 } });
      expect(replies).toHaveLength(1);
      const seek = session.move('seek', 1599)!;
      scope.onmessage({ data: seek });
      expect(replies[1]).toMatchObject({ type: 'state', runId: next.runId, requestId: seek.requestId });
      expect(session.accept(replies[1])).toBe(true);
      expect(session.current?.state.tick).toBe(1599);
      expect(session.current?.scenario).toBe(reply.scenario);
      expect(session.current?.events).toBe(reply.events);
      scope.onmessage({ data: {
        type: 'viewshed', runId: next.runId, leaderId: 'reno', atmosphericFactor: 1,
      } });
      const frame = replies[2];
      expect(frame).toMatchObject({ type: 'viewshed', runId: next.runId, tick: 1599 });
      expect(session.accept(frame)).toBe(true);

      const pendingSeek = session.move('seek', 1603)!;
      scope.onmessage({ data: {
        type: 'viewshed', runId: next.runId, leaderId: 'missing', atmosphericFactor: 1,
      } });
      const viewshedError = replies[3];
      expect(viewshedError).toMatchObject({ type: 'error', runId: next.runId });
      expect('requestId' in viewshedError).toBe(false);
      expect(session.accept(viewshedError)).toBe(true);
      scope.onmessage({ data: pendingSeek });
      expect(session.accept(replies[4])).toBe(true);
      expect(session.current?.state.tick).toBe(1603);
      expect(session.accept(frame)).toBe(false);

      const badSeek = session.move('seek', -1)!;
      scope.onmessage({ data: badSeek });
      const moveError = replies[5];
      expect(moveError).toMatchObject({
        type: 'error', runId: next.runId, requestId: badSeek.requestId,
      });
      expect(session.accept(moveError)).toBe(true);
      expect(session.current?.state.tick).toBe(1603);
      const recovered = session.move('advance', 1605)!;
      scope.onmessage({ data: recovered });
      expect(session.accept(replies[6])).toBe(true);
      expect(session.current?.state.tick).toBe(1605);
      expect(session.begin(baseline).tick).toBe(1605);
    });
  }, 60_000);
});
