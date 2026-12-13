// D139 baseline evidence. Only --write and --verify load the compiled simulator.
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { brotliDecompressSync } from 'node:zlib';
import { COMMITTED_SEEDS, DEFAULT_SEED } from '../app/lib/variants-panel.ts';

const scenarioId = 'little-bighorn-1876';
const scenarioHash = '68325eff';
const registered = Array.from({ length: 50 }, (_, index) => 18760600 + index);
const identity = { schemaVersion: 1, scenarioId, scenarioHash, selectedSeed: registered[0] };
const scenarioPath = `data/scenarios/${scenarioId}/scenario.json`;
const terrainPath = `data/terrain/${scenarioId}`;
const criteriaPath = 'data/calibration/baseline-seed-criteria.json';
const campaignPath = 'reports/d112-campaign-results.json';
const payloadPath = 'public/accuracy/d139.json';
const pinPath = 'app/lib/accuracy-pin.json';
const endTick = 2160;
const wing = ['co-c', 'co-e', 'co-f', 'co-i', 'co-l'];
const coalition = 'lakota-cheyenne-coalition';
const componentIds = ['C1', 'C2', 'C3', 'C4'];

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const textExtensions = new Set(['.json', '.ts', '.mjs']);

export function isTextProvenanceInput(path) {
  for (const ext of textExtensions) {
    if (path.endsWith(ext)) return true;
  }
  return false;
}

export function canonicalizeTextBytes(bytes, path) {
  let text;
  try {
    text = utf8.decode(bytes);
  } catch (error) {
    throw Error(`${path}: invalid UTF-8 text input: ${error.message}`);
  }
  return Buffer.from(text.replaceAll('\r\n', '\n'), 'utf8');
}

const encode = value => Buffer.from(JSON.stringify(value, (key, field) => {
  if (typeof field === 'number' && !Number.isFinite(field)) throw Error(`Non-finite ${key}: ${field}`);
  return field;
}, 2) + '\n');
const parse = (bytes, path) => {
  try {
    return JSON.parse(bytes);
  } catch (error) {
    throw Error(`${path}: ${error.message}`);
  }
};

function expectEqual(id, expected, observed) {
  if (!isDeepStrictEqual(expected, observed)) {
    throw Error(`${id}: expected ${JSON.stringify(expected)}, observed ${JSON.stringify(observed)}`);
  }
}

// Mirror TerrainLoader and TerrainMovementLoader: hash the decoded bytes under
// the logical grid path regardless of whether the clone has the raw files.
async function terrainBytes(path, rootDir = process.cwd()) {
  const fullPath = resolve(rootDir, path);
  try {
    return await readFile(fullPath);
  } catch {
    const compressed = await readFile(fullPath + '.br');
    try {
      return brotliDecompressSync(compressed);
    } catch (error) {
      throw Error(`${path}.br: ${error.message}`);
    }
  }
}

export async function readInputs(rootDir = process.cwd()) {
  const manifestPath = terrainPath + '/manifest.json';
  const bytes = {
    [manifestPath]: canonicalizeTextBytes(await terrainBytes(manifestPath, rootDir), manifestPath),
  };
  const { tiers, rasterLayers } = parse(bytes[manifestPath], manifestPath);
  for (const layer of [tiers.core.elevation, tiers.full.elevation, tiers.core.slope, tiers.full.slope,
    rasterLayers.coverKind, rasterLayers.movementCost]) {
    const path = `${terrainPath}/${layer.path}`;
    if (isTextProvenanceInput(path)) {
      throw Error(`${path}: unexpected text extension for binary terrain layer`);
    }
    bytes[path] = await terrainBytes(path, rootDir);
  }
  const paths = [scenarioPath, criteriaPath, campaignPath, 'docs/o4-corrections-data.json',
    'app/lib/variants-panel.ts', 'scripts/d139-accuracy.mjs'];
  for (const root of ['engine/src', 'src/terrain', 'src/schema', 'src/scenario']) {
    for (const file of await readdir(resolve(rootDir, root), { recursive: true })) {
      if (file.endsWith('.ts')) paths.push(root + '/' + file.replaceAll('\\', '/'));
    }
  }
  await Promise.all(paths.map(async path => {
    if (!isTextProvenanceInput(path)) {
      throw Error(`${path}: unrecognized provenance text input`);
    }
    bytes[path] = canonicalizeTextBytes(await readFile(resolve(rootDir, path)), path);
  }));
  const inputHashes = Object.fromEntries(Object.keys(bytes).sort().map(path => [path, sha256(bytes[path])]));
  const provenance = {
    referenceRevision: '04bbea4', campaignId: 'D112', generatorVersion: 1,
    inputHashes, inputDigest: sha256(JSON.stringify(inputHashes)), criteriaHash: inputHashes[criteriaPath],
    parameterMode: 'default', variantIds: [], tickSeconds: 30, endTick,
    examSeed: 18760625, examMode: 'movement-only',
  };
  const scenario = parse(bytes[scenarioPath], scenarioPath);
  expectEqual(scenarioPath + ' meta.id', scenarioId, scenario.meta.id);
  expectEqual(scenarioPath + ' clock', { start: '03:00', end: '21:00', tickSeconds: 30 }, scenario.clock);
  const archive = parse(bytes[campaignPath], campaignPath);
  const criteria = parse(bytes[criteriaPath], criteriaPath);
  const joined = joinArchive(archive, criteria, provenance.criteriaHash);
  return { scenario, archive, criteria, joined, provenance };
}

function checkHashes(expected, observed) {
  for (const path of new Set([...Object.keys(expected), ...Object.keys(observed)])) {
    expectEqual(`D139 input ${path}`, expected[path], observed[path]);
  }
}

// D112 display quantiles are order statistics, distinct from D80 interpolation.
export function distribution(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const count = sorted.length;
  const at = q => sorted[Math.floor(q * count)];
  return {
    count, min: sorted[0], p25: at(0.25), median: at(0.5), p75: at(0.75), max: sorted.at(-1),
    mean: sorted.reduce((sum, value) => sum + value, 0) / count, sorted,
  };
}

function f4Pass(states) {
  return wing.every(id => states[id] === 'DESTROYED') && states['co-d'] === 'ALIVE';
}

export function joinArchive(archive, criteria, criteriaHash) {
  expectEqual(criteriaPath + ' seedList', registered, criteria.seedList);
  expectEqual('app/lib/variants-panel.ts COMMITTED_SEEDS', registered, COMMITTED_SEEDS);
  expectEqual('app/lib/variants-panel.ts DEFAULT_SEED', identity.selectedSeed, DEFAULT_SEED);
  expectEqual(campaignPath + ' criteriaHash vs ' + criteriaPath, criteriaHash, archive.criteriaHash);
  expectEqual(campaignPath + ' stop.fired', false, archive.stop.fired);
  expectEqual(campaignPath + ' registeredRange', [registered[0], registered.at(-1)], archive.registeredRange);
  expectEqual(campaignPath + ' selection', DEFAULT_SEED, archive.selection.selected.seed);
  expectEqual(campaignPath + ' completedSeeds', registered.length, archive.summary.completedSeeds);
  const index = (name, records) => {
    const bySeed = new Map();
    for (const record of records) {
      const label = `${campaignPath} ${name} seed ${record.seed}`;
      expectEqual(label + ' registered', true, registered.includes(record.seed));
      expectEqual(label + ' duplicate', false, bySeed.has(record.seed));
      bySeed.set(record.seed, record);
    }
    for (const seed of registered) {
      expectEqual(`${campaignPath} ${name} seed ${seed} present`, true, bySeed.has(seed));
    }
    return bySeed;
  };
  const rows = index('rows', archive.rows);
  const outcomes = index('envelopeOutcomes', archive.envelopeOutcomes);
  const observations = index('summary.c4CurrentSeries', archive.summary.c4CurrentSeries);
  return criteria.seedList.map(seed => {
    const row = rows.get(seed);
    const outcome = outcomes.get(seed);
    const label = `${campaignPath} seed ${seed} `;
    expectEqual(label + 'complete', true, row.complete);
    expectEqual(label + 'stopTick', null, row.stopTick);
    expectEqual(label + 'scenarioHash', scenarioHash, row.scenarioHash);
    expectEqual(label + 'components', row.components, outcome.componentScores);
    expectEqual(label + 'composite', row.composite, outcome.composite);
    expectEqual(label + 'c4Current', observations.get(seed), { seed, ...row.c4Current });
    expectEqual(label + 'completeWing from f4', f4Pass(row.f4), row.completeWing);
    return { seed, row, outcome };
  });
}

function evidenceFor(scenario, examRows, holdingRadiusMeters) {
  const reference = (path, { provenance, low, best, high }) => ({
    path, confidence: provenance.confidence, note: provenance.note ?? '',
    sources: provenance.sources.map(source => {
      const citation = scenario.meta.bibliography[source.key]?.citation;
      if (!citation) throw Error(`${scenarioPath} ${path}: missing citation for ${source.key}`);
      return { ...source, citation };
    }),
    ...(low === undefined ? {} : { bounds: { low, best, high } }),
  });
  const evidence = { C1: {}, C2: {}, C3: {}, C4: {} };
  scenario.checkpoints.forEach((cp, i) => {
    const { unitId, minute, toleranceMeters, toleranceMinutes } = cp;
    evidence.C1[cp.id] = { references: [reference(`checkpoints[${i}]`, cp)],
      unitId, minute, toleranceMeters, toleranceMinutes };
  });

  const { calibration } = scenario;
  for (const { id } of scenario.sides) {
    for (const column of ['killed', 'wounded']) {
      const target = calibration.sideCasualties?.[id]?.[column];
      const references = target
        ? [reference(`calibration.sideCasualties.${id}.${column}`, target)]
        : Object.entries(calibration.casualties)
          .filter(([unitId]) => scenario.units.find(unit => unit.id === unitId)?.sideId === id)
          .map(([unitId, band]) => reference(`calibration.casualties.${unitId}.${column}`, band[column]));
      if (references.length) evidence.C2[`${id}:${column}`] = { references };
    }
  }
  calibration.endState.forEach((assertion, i) => {
    const { unitId, condition, byMinute, landmarkId } = assertion;
    const assertionId = `${unitId}:${condition}:${byMinute}`;
    const references = [reference(`calibration.endState[${i}]`, assertion)];
    evidence.C3[assertionId] = { references, unitId, condition, byMinute,
      ...(condition === 'HOLDING_AT' ? { landmarkId, holdingRadiusMeters } : {}) };
    if (condition === 'DESTROYED') {
      evidence.C2['flagship:' + unitId] = { references, unitId, assertionId };
    }
  });

  const exams = new Map(examRows.map(row => [row.eventId, row]));
  expectEqual('C4 event count', scenario.observationEvents.length, examRows.length);
  scenario.observationEvents.forEach((event, i) => {
    const row = exams.get(event.id);
    const label = `${scenarioPath} observationEvents[${i}] ${event.id}`;
    expectEqual(label + ' eventId', event.id, row?.eventId);
    expectEqual(label + ' expectedObserved', event.observed, row.expectedObserved);
    expectEqual(label + ' minute', event.minute, row.minute);
    expectEqual(label + ' confidence', event.provenance.confidence, row.confidence);
    const atmosphericFactor = event.atmosphericFactor ?? 1;
    if (row.factors) expectEqual(label + ' atmosphere', atmosphericFactor, row.factors.atmosphericFactor);
    // Export the exam evidence, not optional spotting diagnostics. At zero
    // distance the engine's angular size, raw score and margin can be infinite.
    const { eventId, minute, confidence, scope, expectedObserved, matched, threshold,
      observerId, targetId, failingFactor, resolutionNote } = row;
    evidence.C4[event.id] = { references: [reference(`observationEvents[${i}]`, event)],
      exam: { eventId, minute, confidence, scope, expectedObserved, matched, threshold,
        observerId, targetId, failingFactor, resolutionNote, predictedObserved: row.predictedObserved ?? null,
        observerPositionOverride: event.observerPosition !== undefined, atmosphericFactor, target: event.target } };
  });
  return evidence;
}

const included = component => component.items.filter(item => item.scope === 'included');
const hits = items => items.filter(item => item.passed).length;

function checkRun(run, { seed, row, outcome }, evidence) {
  const label = `${payloadPath} seed ${seed} vs ${campaignPath}`;
  expectEqual(label + ' seed', seed, run.seed);
  expectEqual(label + ' components', componentIds, run.components.map(c => c.id));
  expectEqual(label + ' composite', row.composite, run.composite);
  expectEqual(label + ' conjunction', run.components.every(c => c.passed), run.passed);
  expectEqual(label + ' f4', row.f4, run.f4);
  expectEqual(label + ' completeWing', row.completeWing, run.completeWing);
  expectEqual(label + ' wingDestructionTick', outcome.wingDestructionTick ?? null, run.wingDestructionTick);
  expectEqual(label + ' five-company destruction', wing.every(id => run.f4[id] === 'DESTROYED'),
    run.wingDestructionTick !== null);

  for (const [index, component] of run.components.entries()) {
    const { id, items, score, weight } = component;
    const key = `${label} ${id}`;
    expectEqual(key + ' weight', [0.35, 0.25, 0.25, 0.15][index], weight);
    expectEqual(key + ' score', row.components[id], score);
    expectEqual(key + ' item IDs', Object.keys(evidence[id]), items.map(item => item.id));
    for (const item of items) {
      const itemKey = key + ' ' + item.id;
      const detail = evidence[id][item.id];
      expectEqual(itemKey + ' verdict', 'boolean', typeof item.passed);
      expectEqual(itemKey + ' scope', true,
        ['included', 'excluded-confidence', 'excluded-provenance'].includes(item.scope));
      for (const field of ['label', 'actual', 'expected', 'confidence']) {
        expectEqual(itemKey + ' ' + field, true, typeof item[field] === 'string' && !!item[field].trim());
      }
      if (detail.references.length === 1) {
        expectEqual(itemKey + ' confidence', detail.references[0].confidence, item.confidence);
      }
      if (id === 'C4') {
        const { matched, predictedObserved, expectedObserved } = detail.exam;
        expectEqual(itemKey + ' prediction', true, predictedObserved === null || typeof predictedObserved === 'boolean');
        expectEqual(itemKey + ' exam match', expectedObserved === predictedObserved, matched);
        expectEqual(itemKey + ' verdict', matched, item.passed);
      }
    }
    const scored = included(component);
    expectEqual(key + ' included', [10, 9, 13, 14][index], scored.length);
    expectEqual(key + ' included score', hits(scored) / scored.length, score);
    // Invariants only. All published verdicts come directly from the scorer.
    const high = scored.filter(item => item.confidence === 'HIGH');
    const pass = id === 'C1' ? score >= 0.5 && hits(high) >= 0.7 * high.length
      : id === 'C4' ? score >= 0.8 : hits(scored) === scored.length;
    expectEqual(key + ' passed', pass, component.passed);
    if (id === 'C4') {
      expectEqual(key + ' c4Current', row.c4Current, { passed: hits(scored), total: scored.length, score });
    }
  }
}

function validatePayload(payload, { joined, archive, scenario, provenance }) {
  for (const [key, value] of Object.entries(identity)) expectEqual(payloadPath + ' ' + key, value, payload[key]);
  expectEqual(payloadPath + ' seeds', registered, payload.seeds);
  checkHashes(payload.provenance.inputHashes, provenance.inputHashes);
  expectEqual(payloadPath + ' provenance', provenance, payload.provenance);
  const { runs, evidence } = payload;
  const examRows = Object.values(evidence.C4).map(detail => detail.exam);
  const expectedEvidence = evidenceFor(scenario, examRows, 250);
  expectEqual(payloadPath + ' evidence', parse(encode(expectedEvidence), scenarioPath), evidence);
  expectEqual(payloadPath + ' runs', joined.length, runs.length);
  runs.forEach((run, i) => checkRun(run, joined[i], evidence));
  const compositePercent = distribution(runs.map(run => run.composite * 100));
  expectEqual(campaignPath + ' summary.compositePercent', archive.summary.compositePercent, compositePercent);
  const five = runs.filter(run => run.wingDestructionTick !== null).length;
  const f4 = runs.filter(run => run.completeWing).length;
  expectEqual(campaignPath + ' wing ticks', joined.filter(({ outcome }) =>
    outcome.wingDestructionTick != null).length, five);
  expectEqual(campaignPath + ' completeWingSeeds', archive.summary.completeWingSeeds, f4);
  const gates = componentIds.map((id, i) => `${id}=${runs.filter(r => r.components[i].passed).length}`);
  return `gate passes ${gates.join(' ')} together=${runs.filter(run => run.passed).length}; ` +
    `five destroyed=${five} F4=${f4}; selected=${payload.selectedSeed}`;
}

async function replay({ scenario, criteria, joined, provenance, archive }) {
  const { createSim } = await import('../dist/engine/src/index.js');
  const { runObservationExam } = await import('../dist/engine/src/exam.js');
  const { scoreCalibrationRun, END_STATE_HOLDING_RADIUS_METERS } = await import('../dist/engine/src/score.js');
  const { extractEmergentOutcomes } = await import('../dist/engine/src/envelope.js');
  const { selectBaselineSeed } = await import('../dist/engine/src/baseline-selection.js');
  const { TerrainMovementLoader } = await import('../dist/src/terrain/movement-loader.js');
  const terrain = await TerrainMovementLoader.fromDirectory(terrainPath);
  const observationRows = runObservationExam(scenario, terrain).rows;
  const evidence = parse(encode(evidenceFor(scenario, observationRows, END_STATE_HOLDING_RADIUS_METERS)), scenarioPath);
  const coalitionIds = new Set(scenario.units.filter(unit => unit.sideId === coalition &&
    unit.kind !== 'NONCOMBATANT_CAMP' && unit.id !== 'pony-herd').map(unit => unit.id));
  const runs = [];
  const outcomes = [];
  for (const entry of joined) {
    const { seed, row } = entry;
    const label = `seed ${seed} ${scenarioPath} default vs ${campaignPath}`;
    const sim = createSim(scenario, { seed, terrain });
    expectEqual(label + ' scenarioHash', row.scenarioHash, sim.scenarioHash);
    sim.run(endTick);
    const state = sim.state();
    expectEqual(label + ' tick', endTick, state.tick);
    const events = sim.events();
    const card = scoreCalibrationRun({ scenario: sim.scenario, terrain, state,
      tracks: sim.tracks(), events, observationRows, seed });
    expectEqual(label + ' variantIds', [], card.variantIds);
    const { components, composite, passed } = card;
    const outcome = extractEmergentOutcomes(sim.scenario, terrain, state, events, card);
    // D112 JSON omits the optional tick when the wing survives.
    expectEqual(label + ' extractEmergentOutcomes', entry.outcome, parse(encode(outcome), label));
    outcomes.push(outcome);

    const units = new Map(state.units.map(unit => [unit.id, unit]));
    const total = (ids, field) => [...ids].reduce((sum, id) => sum + units.get(id)[field], 0);
    expectEqual(label + ' coalitionKilled', row.coalitionKilled, total(coalitionIds, 'killed'));
    expectEqual(label + ' coalitionWounded', row.coalitionWounded, total(coalitionIds, 'wounded'));
    const f4 = Object.fromEntries([...wing, 'co-d'].map(id => [id, units.get(id).endState ?? 'ALIVE']));
    const run = { seed, components, composite, passed, wingDestructionTick: outcome.wingDestructionTick ?? null,
      f4, completeWing: f4Pass(f4) };
    checkRun(run, entry, evidence);
    runs.push(run);
    if (runs.length % 10 === 0) console.log(`D139 ${runs.length}/${joined.length} through seed ${seed}`);
  }
  const selectedSeed = selectBaselineSeed(outcomes, criteria).selected?.seed;
  expectEqual(campaignPath + ' D80 selected seed', archive.selection.selected.seed, selectedSeed);
  return { ...identity, selectedSeed, seeds: criteria.seedList, provenance, runs, evidence };
}

function makePin(payloadBytes, provenance) {
  return { ...identity, inputDigest: provenance.inputDigest, payloadSha256: sha256(payloadBytes) };
}

function report(mode, pin, summary) {
  console.log(`D139 ${mode} PASS: ${registered.length}/${registered.length} D112 ` +
    (mode === '--check' ? 'saved rows checked offline' : 'exact replay comparisons') + ', 0 mismatches');
  console.log(summary);
  console.log(`inputDigest=${pin.inputDigest}\npayloadSha256=${pin.payloadSha256}`);
}

// Asset preparation uses this branch even when dist/ is absent.
export async function checkAccuracy(rootDir = process.cwd()) {
  const pinBytes = await readFile(resolve(rootDir, pinPath));
  const pin = parse(pinBytes, pinPath);
  const bytes = await readFile(resolve(rootDir, payloadPath));
  expectEqual(payloadPath + ' SHA-256 vs ' + pinPath, pin.payloadSha256, sha256(bytes));
  const payload = parse(bytes, payloadPath);
  expectEqual(payloadPath + ' canonical LF bytes', sha256(encode(payload)), sha256(bytes));
  const inputs = await readInputs(rootDir);
  const summary = validatePayload(payload, inputs);
  const expectedPin = makePin(bytes, inputs.provenance);
  expectEqual(pinPath, expectedPin, pin);
  expectEqual(pinPath + ' canonical LF bytes', sha256(encode(expectedPin)), sha256(pinBytes));
  report('--check', pin, summary);
}

async function main(mode) {
  if (mode === '--check') return checkAccuracy();
  if (!['--write', '--verify'].includes(mode)) throw Error('Use --write, --check or --verify');
  const inputs = await readInputs();
  const payload = await replay(inputs);
  const bytes = encode(payload);
  const summary = validatePayload(parse(bytes, payloadPath), inputs);
  const pin = makePin(bytes, inputs.provenance);
  // A long replay must never be published with mixed input versions.
  checkHashes(inputs.provenance.inputHashes, (await readInputs()).provenance.inputHashes);
  if (mode === '--write') {
    await mkdir(dirname(payloadPath), { recursive: true });
    await writeFile(payloadPath, bytes);
    await writeFile(pinPath, encode(pin));
  } else {
    for (const [path, generated] of [[payloadPath, bytes], [pinPath, encode(pin)]]) {
      const saved = await readFile(path);
      if (!saved.equals(generated)) {
        throw Error(`${path}: expected SHA-256 ${sha256(saved)}, regenerated ${sha256(generated)}`);
      }
    }
  }
  report(mode, pin, summary);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main(process.argv[2]);
}
