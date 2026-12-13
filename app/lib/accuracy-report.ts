import pin from './accuracy-pin.json';
import { COMMITTED_SEEDS, DEFAULT_SEED } from './variants-panel';

export const C5_LABEL = 'Limited headless evidence · no 50-run C5 result.';

const gates = ['C1', 'C2', 'C3', 'C4'] as const;
type Gate = typeof gates[number];

export interface Item {
  id: string;
  label: string;
  confidence: string;
  scope: 'included' | 'excluded-confidence' | 'excluded-provenance';
  passed: boolean;
  expected: string;
  actual: string;
}

export interface Component {
  id: Gate;
  label: string;
  weight: number;
  score: number;
  passed: boolean;
  gate: string;
  items: Item[];
}

export interface Run {
  seed: number;
  components: Component[];
  composite: number;
  passed: boolean;
  wingDestructionTick: number | null;
  f4: Record<string, 'ALIVE' | 'DESTROYED'>;
  completeWing: boolean;
}

interface Exam {
  eventId: string;
  minute: number;
  confidence: string;
  scope: string;
  expectedObserved: boolean;
  predictedObserved: boolean | null;
  matched: boolean;
  observerPositionOverride: boolean;
  atmosphericFactor: number;
  resolutionNote: string;
  failingFactor?: string;
  target: { description: string; unitId?: string; landmarkId?: string };
}

export interface Evidence {
  references: {
    path: string;
    confidence: string;
    note: string;
    sources: { key: string; locus?: string; citation: string }[];
    bounds?: { low: number; best: number; high: number };
  }[];
  unitId?: string;
  minute?: number;
  toleranceMeters?: number;
  toleranceMinutes?: number;
  assertionId?: string;
  byMinute?: number;
  condition?: string;
  landmarkId?: string;
  holdingRadiusMeters?: number;
  exam?: Exam;
}

export interface AccuracyReport {
  schemaVersion: number;
  scenarioId: string;
  scenarioHash: string;
  selectedSeed: number;
  seeds: number[];
  runs: Run[];
  evidence: Record<Gate, Record<string, Evidence>>;
  provenance: {
    referenceRevision: string;
    campaignId: string;
    generatorVersion: number;
    inputHashes: Record<string, string>;
    inputDigest: string;
    criteriaHash: string;
    parameterMode: string;
    variantIds: string[];
    tickSeconds: number;
    endTick: number;
    examSeed: number;
    examMode: string;
  };
}

export function countItems(items: readonly { scope: string; passed: boolean }[]) {
  const included = items.filter(item => item.scope === 'included');
  return { hits: included.filter(item => item.passed).length, total: included.length };
}

export function verdict(passed: boolean) {
  return passed ? 'PASS' : 'FAIL';
}

export function distribution(values: readonly number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.floor(q * sorted.length)];
  return {
    min: sorted[0], q1: at(.25), median: at(.5), q3: at(.75), max: sorted[sorted.length - 1],
    mean: sorted.reduce((sum, value) => sum + value, 0) / sorted.length,
  };
}

export function summarizeReport(report: AccuracyReport) {
  return distribution(report.runs.map(run => run.composite));
}

export function selectReport(
  report: AccuracyReport,
  selection: { seed: number; variantIds: readonly string[] },
  detailSeed = report.selectedSeed,
) {
  const baseline = report.runs.find(run => run.seed === report.selectedSeed)!;
  const playback = selection.variantIds.length ? undefined : report.runs.find(run => run.seed === selection.seed);
  return { baseline, playback, detail: playback?.seed === detailSeed ? playback : baseline };
}

export function createRequestSequence() {
  let sequence = 0;
  return {
    begin: () => ++sequence,
    cancel: () => { sequence++; },
    isCurrent: (token: number) => token === sequence,
  };
}

function requireValid(condition: unknown, field: string): asserts condition {
  if (!condition) throw new Error('Invalid accuracy evidence for ' + field);
}

const text = (value: unknown) => typeof value === 'string' && !!value.trim();
const nonnegative = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const minute = (value: unknown) => nonnegative(value) && Number.isInteger(value) && Number(value) <= 1080;
const tier = (value: string) => ['HIGH', 'MEDIUM', 'LOW', 'DISPUTED', 'MIXED'].includes(value);

function checkEvidence(gate: Gate, id: string, detail: Evidence) {
  const { references, exam } = detail;
  requireValid(text(id) && Array.isArray(references) && references.length, id);
  for (const ref of references) {
    requireValid(text(ref.path) && tier(ref.confidence) && typeof ref.note === 'string' &&
      Array.isArray(ref.sources) && ref.sources.length && ref.sources.every(source =>
        text(source.key) && text(source.citation) && (source.locus === undefined || text(source.locus))), id);
    if (ref.bounds) {
      const { low, best, high } = ref.bounds;
      requireValid([low, best, high].every(nonnegative) && low <= best && best <= high, id);
    }
  }
  if (gate === 'C1') {
    requireValid(text(detail.unitId) && minute(detail.minute) && nonnegative(detail.toleranceMeters) &&
      nonnegative(detail.toleranceMinutes), id);
  } else if (gate === 'C2') {
    requireValid(id.startsWith('flagship:') ? text(detail.assertionId) && id === 'flagship:' + detail.unitId
      : references.every(ref => ref.bounds), id);
  } else if (gate === 'C3') {
    requireValid(text(detail.unitId) && text(detail.condition) && minute(detail.byMinute) &&
      [detail.unitId, detail.condition, detail.byMinute].join(':') === id, id);
    if (detail.condition === 'HOLDING_AT') {
      requireValid(detail.holdingRadiusMeters === 250 && text(detail.landmarkId), id);
    }
  } else {
    requireValid(exam && exam.eventId === id && minute(exam.minute) && tier(exam.confidence) &&
      text(exam.scope) && typeof exam.expectedObserved === 'boolean' &&
      (exam.predictedObserved === null || typeof exam.predictedObserved === 'boolean') &&
      exam.matched === (exam.expectedObserved === exam.predictedObserved) &&
      typeof exam.observerPositionOverride === 'boolean' && nonnegative(exam.atmosphericFactor) &&
      exam.atmosphericFactor <= 1 && text(exam.target.description) && text(exam.resolutionNote) &&
      (exam.failingFactor === undefined || text(exam.failingFactor)), id);
  }
}

// Consistency checks only. Never replace item verdicts, infer scope or score the simulation here.
function checkComponent(component: Component, index: number, evidence: AccuracyReport['evidence']) {
  const { id, label, weight, gate, items, score, passed } = component;
  requireValid(id === gates[index] && text(label) && text(gate) &&
    weight === [.35, .25, .25, .15][index], id);
  const keys = Object.keys(evidence[id]);
  requireValid(Array.isArray(items) && keys.length === items.length, id);
  items.forEach((item, i) => {
    const detail = evidence[id][keys[i]];
    requireValid(item.id === keys[i] && text(item.label) && text(item.expected) && text(item.actual) &&
      tier(item.confidence) && typeof item.passed === 'boolean' &&
      ['included', 'excluded-confidence', 'excluded-provenance'].includes(item.scope), keys[i]);
    if (detail.references.length === 1) {
      requireValid(item.confidence === detail.references[0].confidence, keys[i]);
    }
    if (id === 'C2' && !item.id.startsWith('flagship:')) {
      requireValid(/^\d+$/.test(item.actual) && Number.isSafeInteger(Number(item.actual)), item.id);
    }
    if (id === 'C4') {
      const exam = detail.exam!;
      requireValid(item.passed === exam.matched && item.confidence === exam.confidence &&
        item.expected === (exam.expectedObserved ? 'seen' : 'unseen') &&
        item.actual === (exam.predictedObserved === null ? 'unresolved' : exam.predictedObserved ? 'seen' : 'unseen'),
        item.id);
    }
  });
  const { hits, total } = countItems(items);
  requireValid(total === [10, 9, 13, 14][index] && score === hits / total, id);
  const high = countItems(items.filter(item => item.confidence === 'HIGH'));
  const consistent = id === 'C1' ? score >= .5 && high.hits >= .7 * high.total
    : id === 'C4' ? score >= .8 : hits === total;
  requireValid(passed === consistent, id + ' verdict');
}

const wing = ['co-c', 'co-e', 'co-f', 'co-i', 'co-l'];

export function validateReport(value: unknown): AccuracyReport {
  const report = value as AccuracyReport;
  requireValid(report?.schemaVersion === 1 && pin.schemaVersion === report.schemaVersion &&
    report.scenarioId === pin.scenarioId && report.scenarioHash === pin.scenarioHash &&
    report.selectedSeed === pin.selectedSeed && report.selectedSeed === DEFAULT_SEED, 'identity');
  const { seeds, provenance: p, runs, evidence } = report;
  requireValid(p.referenceRevision === '04bbea4' && p.campaignId === 'D112' && p.generatorVersion === 1 &&
    p.inputDigest === pin.inputDigest && p.parameterMode === 'default' &&
    Array.isArray(p.variantIds) && !p.variantIds.length && p.tickSeconds === 30 && p.endTick === 2160 &&
    p.examSeed === 18760625 && p.examMode === 'movement-only', 'provenance');
  requireValid(p.criteriaHash === p.inputHashes['data/calibration/baseline-seed-criteria.json'] &&
    text(p.criteriaHash) && Object.values(p.inputHashes).every(hash => /^[a-f0-9]{64}$/.test(hash)), 'hashes');
  requireValid(Array.isArray(seeds) && Array.isArray(runs) && seeds.length === COMMITTED_SEEDS.length &&
    runs.length === seeds.length && Object.keys(evidence).length === gates.length, 'coverage');
  for (const gate of gates) {
    for (const [id, detail] of Object.entries(evidence[gate])) checkEvidence(gate, id, detail);
  }
  for (const detail of Object.values(evidence.C2)) {
    if (detail.assertionId) requireValid(evidence.C3[detail.assertionId]?.unitId === detail.unitId, detail.assertionId);
  }
  for (const id of ['us-7th-cavalry:wounded', 'lakota-cheyenne-coalition:wounded', 'lakota-cheyenne-coalition:killed']) {
    requireValid(evidence.C2[id], id);
  }
  const herd = evidence.C4['obs-scouts-pony-herd'].exam!;
  const haze = evidence.C4['obs-custer-crows-nest-haze'].exam!;
  requireValid(herd.minute === 60 && herd.target.unitId === 'pony-herd' && herd.expectedObserved &&
    haze.minute === 300 && haze.target.landmarkId === 'village-s-end' && !haze.expectedObserved &&
    haze.atmosphericFactor === .5, 'Crow’s Nest');
  for (const [index, seed] of COMMITTED_SEEDS.entries()) {
    const run = runs[index];
    requireValid(seeds[index] === seed && run.seed === seed && Array.isArray(run.components) &&
      run.components.length === gates.length, String(seed));
    run.components.forEach((component, i) => checkComponent(component, i, evidence));
    requireValid(run.passed === run.components.every(c => c.passed) &&
      run.composite === run.components.reduce((sum, c) => sum + c.weight * c.score, 0), String(seed));
    const tick = run.wingDestructionTick;
    const destroyed = wing.every(id => run.f4[id] === 'DESTROYED');
    requireValid([...wing, 'co-d'].every(id => ['ALIVE', 'DESTROYED'].includes(run.f4[id])) &&
      (tick === null || (Number.isInteger(tick) && tick >= 0 && tick <= p.endTick)) &&
      destroyed === (tick !== null) && run.completeWing === (destroyed && run.f4['co-d'] === 'ALIVE'), 'F4');
  }
  return report;
}

async function digest(bytes: ArrayBuffer) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function verifyReport(bytes: ArrayBuffer) {
  requireValid(await digest(bytes) === pin.payloadSha256, 'payload digest');
  const report = validateReport(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
  const hashes = new TextEncoder().encode(JSON.stringify(report.provenance.inputHashes));
  requireValid(await digest(hashes.buffer) === pin.inputDigest, 'input digest');
  return report;
}

export async function fetchReport() {
  const response = await fetch('/accuracy/d139.json?v=' + pin.payloadSha256, {
    mode: 'same-origin', cache: 'no-store', redirect: 'error',
  });
  if (!response.ok) throw new Error('Accuracy data unavailable');
  return verifyReport(await response.arrayBuffer());
}
