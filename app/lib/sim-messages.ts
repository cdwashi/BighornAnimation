import type { SimEvent } from '../../engine/src/events';
import type { SpottingEvent } from '../../engine/src/spotting';
import type { SimState } from '../../engine/src/state';
import type { Scenario } from '../../src/schema/scenario-schema';

export type WorkerInitRequest = {
  type: 'init';
  tick: number;
  seed: number;
  variantIds: string[];
};

export type WorkerRequest = { runId: number } & (
  | WorkerInitRequest
  | { type: 'seek'; tick: number; requestId: number }
  | { type: 'advance'; tick: number; requestId: number }
  | { type: 'viewshed'; leaderId: string; atmosphericFactor: number }
);

export type WorkerResponse = { runId: number } & (
  | {
    type: 'ready';
    scenario: Scenario;
    state: SimState;
    events: SimEvent[];
    spottingEvents: SpottingEvent[];
    runMilliseconds: number;
  }
  | { type: 'state'; requestId: number; state: SimState }
  | {
    type: 'viewshed';
    leaderId: string;
    tick: number;
    width: number;
    height: number;
    values: Uint8ClampedArray;
    milliseconds: number;
  }
  | { type: 'error'; message: string; requestId?: number }
);
