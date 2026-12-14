/// <reference lib="webworker" />

import scenarioData from '../data/scenarios/little-bighorn-1876/scenario.json';
import { createSim, type Simulator } from '../engine/src/index';
import { createSpottingRuntime, observerSignature, type SpottingRuntime } from '../engine/src/spotting';
import type { SaveFile } from '../engine/src/serialize';
import type { Scenario } from '../src/schema/scenario-schema';
import { TerrainMovementLoader } from '../src/terrain/movement-loader';
import { computeViewshedRaster, prepareViewshedCover } from '../src/terrain/viewshed';
import type { WorkerInitRequest, WorkerRequest, WorkerResponse } from './lib/sim-messages';

const baseline = scenarioData as unknown as Scenario;
const workerScope = typeof self === 'undefined'
  ? undefined
  : self as unknown as DedicatedWorkerGlobalScope;
let terrain: TerrainMovementLoader;
let terrainPromise: Promise<TerrainMovementLoader> | undefined;
let sim: Simulator;
let fullSave: SaveFile;
let spottingRuntime: SpottingRuntime;
let activeRunId: number | undefined;
let ready = false;
const viewshedCache = new Map<string, { width: number; height: number; values: Uint8ClampedArray }>();

function send(message: WorkerResponse, transfer: Transferable[] = []): void {
  if (!workerScope) throw new Error('Worker response requested outside a worker scope');
  workerScope.postMessage(message, transfer);
}

export function createSimulatorFromInitRequest(
  request: WorkerInitRequest,
  movementTerrain: TerrainMovementLoader,
): Simulator {
  return createSim(baseline, {
    seed: request.seed,
    terrain: movementTerrain,
    variants: request.variantIds,
  });
}

async function initialize(request: Extract<WorkerRequest, { type: 'init' }>): Promise<void> {
  if (!workerScope) throw new Error('Simulation initialization requires a worker scope');
  const { runId } = request;
  activeRunId = runId;
  ready = false;
  terrainPromise ??= TerrainMovementLoader.fromUrl(
    new URL('/terrain/manifest.json', workerScope.location.origin),
  );
  const loadedTerrain = await terrainPromise;
  if (runId !== activeRunId) return;
  terrain = loadedTerrain;
  sim = createSimulatorFromInitRequest(request, terrain);
  const { scenario } = sim;
  spottingRuntime = createSpottingRuntime(scenario, terrain);
  prepareViewshedCover(spottingRuntime, terrain.fullBounds(), 30);
  viewshedCache.clear();
  const endTick = (18 * 60 * 60) / scenario.clock.tickSeconds;
  const started = performance.now();
  sim.run(endTick);
  const runMilliseconds = performance.now() - started;
  fullSave = sim.save(true);
  // The saved opening frame is already processed. Loading tick zero processes it again.
  fullSave.keyframes = fullSave.keyframes?.filter((frame) => frame.tick !== 0);
  const events = [...sim.events()];
  const spottingEvents = [...sim.spottingEvents()];
  sim.load(fullSave, { useKeyframes: true, targetTick: request.tick });
  ready = true;
  send({ type: 'ready', runId, scenario, state: sim.state(), events, spottingEvents, runMilliseconds });
}

function move(request: Extract<WorkerRequest, { type: 'advance' | 'seek' }>): void {
  const { tick, runId, requestId } = request;
  const delta = tick - sim.state().tick;
  if (request.type === 'seek' || delta < 0 || delta > 10) {
    sim.load(fullSave, { useKeyframes: true, targetTick: tick });
  } else {
    sim.run(tick);
  }
  send({ type: 'state', runId, requestId, state: sim.state() });
}

function viewshed(request: Extract<WorkerRequest, { type: 'viewshed' }>): void {
  const { runId, leaderId, atmosphericFactor } = request;
  const { scenario } = sim;
  const leader = scenario.leaders.find((item) => item.id === leaderId);
  if (!leader) throw new Error(`Unknown leader ${leaderId}`);
  const attached = sim.state().units.find((unit) => unit.id === leader.attachedToUnitId);
  if (!attached) throw new Error(`Leader ${leaderId} has no attached runtime unit`);
  const key = `${leaderId}:${sim.state().tick}:${atmosphericFactor}`;
  let raster = viewshedCache.get(key);
  const started = performance.now();
  if (!raster) {
    const observer = observerSignature(scenario, attached, spottingRuntime.config);
    raster = computeViewshedRaster(terrain, spottingRuntime, {
      bounds: terrain.fullBounds(),
      resolutionMeters: 30,
      observer: attached.position,
      observerHeightMeters: observer.heightMeters,
      targetHeightMeters: spottingRuntime.config.heightStanding,
      atmosphericFactor,
    });
    viewshedCache.set(key, raster);
  }
  const milliseconds = performance.now() - started;
  const values = raster.values.slice();
  send({
    type: 'viewshed', runId, leaderId, tick: sim.state().tick,
    width: raster.width, height: raster.height, values, milliseconds,
  }, [values.buffer]);
}

function handleRequest(request: WorkerRequest): void {
  const reportError = (error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    send(request.type === 'advance' || request.type === 'seek'
      ? { type: 'error', runId: request.runId, requestId: request.requestId, message }
      : { type: 'error', runId: request.runId, message });
  };
  if (request.type === 'init') {
    void initialize(request).catch(reportError);
    return;
  }
  if (!ready || request.runId !== activeRunId) return;
  try {
    if (request.type === 'viewshed') viewshed(request);
    else move(request);
  } catch (error) {
    reportError(error);
  }
}

if (workerScope) workerScope.onmessage = (event: MessageEvent<WorkerRequest>): void => {
  const request = event.data;
  handleRequest(request);
};
