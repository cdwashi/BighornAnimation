/// <reference lib="webworker" />

import scenarioData from '../data/scenarios/little-bighorn-1876/scenario.json';
import { createSim, type Simulator } from '../engine/src/index';
import { createSpottingRuntime, observerSignature, type SpottingRuntime } from '../engine/src/spotting';
import type { SaveFile } from '../engine/src/serialize';
import type { Scenario } from '../src/schema/scenario-schema';
import { TerrainMovementLoader } from '../src/terrain/movement-loader';
import { computeViewshedRaster, prepareViewshedCover } from '../src/terrain/viewshed';
import type { WorkerInitRequest, WorkerRequest, WorkerResponse } from './lib/sim-messages';

const scenario = scenarioData as unknown as Scenario;
const workerScope = typeof self === 'undefined'
  ? undefined
  : self as unknown as DedicatedWorkerGlobalScope;
let terrain: TerrainMovementLoader;
let terrainPromise: Promise<TerrainMovementLoader> | undefined;
let sim: Simulator;
let fullSave: SaveFile;
let spottingRuntime: SpottingRuntime;
let initializeVersion = 0;
const viewshedCache = new Map<string, { width: number; height: number; values: Uint8ClampedArray }>();

function send(message: WorkerResponse, transfer: Transferable[] = []): void {
  if (!workerScope) throw new Error('Worker response requested outside a worker scope');
  workerScope.postMessage(message, transfer);
}

export function createSimulatorFromInitRequest(
  request: WorkerInitRequest,
  movementTerrain: TerrainMovementLoader,
): Simulator {
  return createSim(scenario, {
    seed: request.seed,
    terrain: movementTerrain,
    variants: request.variantIds,
  });
}

async function initialize(request: WorkerInitRequest): Promise<void> {
  if (!workerScope) throw new Error('Simulation initialization requires a worker scope');
  const version = ++initializeVersion;
  terrainPromise ??= TerrainMovementLoader.fromUrl(
    new URL('/terrain/manifest.json', workerScope.location.origin),
  );
  const loadedTerrain = await terrainPromise;
  if (version !== initializeVersion) return;
  terrain = loadedTerrain;
  spottingRuntime ??= createSpottingRuntime(scenario, terrain);
  prepareViewshedCover(spottingRuntime, terrain.fullBounds(), 30);
  viewshedCache.clear();
  sim = createSimulatorFromInitRequest(request, terrain);
  const endTick = (18 * 60 * 60) / scenario.clock.tickSeconds;
  const started = performance.now();
  sim.run(endTick);
  const runMilliseconds = performance.now() - started;
  fullSave = sim.save(true);
  const events = [...sim.events()];
  const spottingEvents = [...sim.spottingEvents()];
  sim.load(fullSave, { useKeyframes: true, targetTick: request.tick });
  send({ type: 'ready', state: sim.state(), events, spottingEvents, runMilliseconds });
}

function seek(tick: number): void {
  sim.load(fullSave, { useKeyframes: true, targetTick: tick });
  send({ type: 'state', state: sim.state() });
}

function advance(tick: number): void {
  if (tick < sim.state().tick) seek(tick);
  else if (tick - sim.state().tick > 10) {
    sim.load(fullSave, { useKeyframes: true, targetTick: tick });
    send({ type: 'state', state: sim.state() });
  }
  else {
    sim.run(tick);
    send({ type: 'state', state: sim.state() });
  }
}

function viewshed(leaderId: string, atmosphericFactor: number): void {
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
    type: 'viewshed', leaderId, tick: sim.state().tick,
    width: raster.width, height: raster.height, values, milliseconds,
  }, [values.buffer]);
}

function handleRequest(request: WorkerRequest): void {
  try {
    if (request.type === 'init') void initialize(request).catch(reportError);
    else if (request.type === 'seek') seek(request.tick);
    else if (request.type === 'advance') advance(request.tick);
    else viewshed(request.leaderId, request.atmosphericFactor);
  } catch (error) {
    reportError(error);
  }
}

if (workerScope) workerScope.onmessage = (event: MessageEvent<WorkerRequest>): void => {
  const request = event.data;
  handleRequest(request);
};

function reportError(error: unknown): void {
  send({ type: 'error', message: error instanceof Error ? error.message : String(error) });
}
