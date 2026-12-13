import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  C5_LABEL, countItems, createRequestSequence, fetchReport, selectReport, summarizeReport,
  validateReport, verdict, verifyReport, type AccuracyReport,
} from '../app/lib/accuracy-report';
import { distribution, joinArchive } from '../scripts/d139-accuracy.mjs';
import {
  scoreCasualtyComponent, scoreCheckpointComponent, scoreEndStateComponent,
  scoreObservationComponent, weightedComposite, type ComponentScore, type ScoreRunInput,
} from '../engine/src/score';
import pin from '../app/lib/accuracy-pin.json';
import { baselineSimulationSelection } from '../app/lib/variants-panel';

const read = (path: string) => readFileSync(path, 'utf8');
const digest = (text: string) => createHash('sha256').update(text).digest('hex');
const criteriaBytes = read('data/calibration/baseline-seed-criteria.json').replaceAll('\r\n', '\n');
const criteria = JSON.parse(criteriaBytes);
const archiveBytes = read('reports/d112-campaign-results.json').replaceAll('\r\n', '\n');
const archive = JSON.parse(archiveBytes);
const payloadBytes = read('public/accuracy/d139.json');
const scenario: ScoreRunInput['scenario'] = JSON.parse(read('data/scenarios/little-bighorn-1876/scenario.json'));
const coalition = 'lakota-cheyenne-coalition';
const wounded = coalition + ':wounded';
const herd = 'obs-scouts-pony-herd';
const haze = 'obs-custer-crows-nest-haze';

describe('D139 archive join', () => {
  const join = (data: typeof archive) => joinArchive(data, criteria, digest(criteriaBytes));

  it('joins independently reordered series by seed without mutating inputs', () => {
    const copy = structuredClone(archive);
    copy.rows.reverse();
    copy.envelopeOutcomes.push(copy.envelopeOutcomes.shift());
    copy.summary.c4CurrentSeries.unshift(copy.summary.c4CurrentSeries.pop());
    const before = JSON.stringify(copy);
    const joined = join(copy);
    expect(joined).toEqual(join(archive));
    expect(joined.map(({ seed }: { seed: number }) => seed)).toEqual(criteria.seedList);
    for (const { seed, row, outcome } of joined) {
      expect([row.seed, outcome.seed]).toEqual([seed, seed]);
    }
    expect(JSON.stringify(copy)).toBe(before);
    expect(archive).toEqual(JSON.parse(archiveBytes));
    expect(criteria).toEqual(JSON.parse(criteriaBytes));
  });

  const mutations: [string, (copy: typeof archive) => void, RegExp][] = [
    ['duplicate seed', a => a.rows.push(a.rows[0]), /duplicate/],
    ['missing outcome', a => a.envelopeOutcomes.pop(), /present/],
    ['missing observation', a => a.summary.c4CurrentSeries.pop(), /present/],
    ['unknown seed', a => a.rows[0].seed = 0, /registered/],
    ['incomplete run', a => a.rows[0].complete = false, /complete/],
    ['wrong stream', a => a.rows[0].scenarioHash = '00000000', /scenarioHash/],
    ['swapped selection', a => a.selection.selected.seed++, /selection/],
    ['wrong criteria', a => a.criteriaHash = 'bad', /criteriaHash/],
    ['broken F4', a => a.rows[0].completeWing = !a.rows[0].completeWing, /completeWing/],
  ];
  it.each(mutations)('rejects %s', (_, mutate, error) => {
    const copy = structuredClone(archive);
    mutate(copy);
    expect(() => join(copy)).toThrow(error);
  });
});

const saved = JSON.parse(payloadBytes);
const runs: AccuracyReport['runs'] = saved.runs;
const baseline = runs[0];
const included = (c: ComponentScore) => c.items.filter(i => i.scope === 'included');
const hits = (c: ComponentScore) => included(c).filter(i => i.passed).length;
const percent = (n: number) => (100 * n).toFixed(4);
const item = (c: ComponentScore, id: string) => c.items.find(i => i.id === id)!;

describe('D139 saved evidence', () => {
  it('reproduces canonical bytes and both pins from the saved evidence', () => {
    expect(JSON.stringify(saved, null, 2) + '\n').toBe(payloadBytes);
    expect(digest(payloadBytes)).toBe(pin.payloadSha256);
    const hashes = saved.provenance.inputHashes;
    expect(Object.keys(hashes)).toEqual(Object.keys(hashes).sort());
    expect(digest(JSON.stringify(hashes))).toBe(pin.inputDigest);
    expect(saved.provenance.inputDigest).toBe(pin.inputDigest);
    expect(hashes['reports/d112-campaign-results.json']).toBe(digest(archiveBytes));
    expect(saved.provenance.criteriaHash).toBe(digest(criteriaBytes));
  });

  it('reconstructs the gate table from included items and same-run verdicts', () => {
    expect(runs.map(r => r.seed)).toEqual(criteria.seedList);
    expect(baseline.seed).toBe(18760600);
    expect(baseline.components.map(c => [c.id, hits(c), included(c).length, c.passed])).toEqual([
      ['C1', 5, 10, false], ['C2', 6, 9, false], ['C3', 4, 13, false], ['C4', 12, 14, true],
    ]);
    const high = included(baseline.components[0]).filter(i => i.confidence === 'HIGH');
    expect([high.filter(i => i.passed).length, high.length]).toEqual([2, 5]);
    for (const r of runs) {
      expect(r.components.map(c => included(c).length)).toEqual([10, 9, 13, 14]);
      expect(r.components.map(c => c.weight)).toEqual([0.35, 0.25, 0.25, 0.15]);
      const total = r.components.reduce((sum, c) => sum + c.weight * hits(c) / included(c).length, 0);
      expect(r.composite).toBeCloseTo(total, 14);
      expect(r.passed).toBe(r.components.every(c => c.passed));
    }
    expect(baseline.components.map((_, index) => {
      const column = runs.map(r => r.components[index]);
      return [column.filter(c => c.passed).length, Math.min(...column.map(hits)), Math.max(...column.map(hits))];
    })).toEqual([[0, 5, 5], [0, 2, 7], [0, 2, 5], [50, 12, 12]]);
    expect(runs.filter(r => r.passed)).toHaveLength(0);
  });

  it('uses sorted index 25 for the median and preserves seed order', () => {
    const values = runs.map(r => r.composite);
    const sorted = [...values].sort((a, b) => a - b);
    const mean = values.reduce((a, b) => a + b, 0) / 50;
    expect([values[0], mean, sorted[25], sorted[12], sorted[37], sorted[0], sorted[49]].map(percent))
      .toEqual(['54.7161', '52.5409', '54.7161', '48.3059', '56.6392', '43.6050', '59.4170']);
    expect(sorted[24]).not.toBe(sorted[25]);
    const result = distribution(values);
    expect(result).toMatchObject({ sorted, median: sorted[25], p25: sorted[12], p75: sorted[37] });
    expect(result.mean).toBeCloseTo(mean, 14);
    expect(distribution([...values].reverse())).toEqual(result);
    expect(values).toEqual(runs.map(r => r.composite));
    expect([percent(values[25]), ...runs[25].components.slice(1, 3).map(hits)]).toEqual(['51.0836', 4, 5]);
  });

  it('distinguishes wing destruction from F4 survival of D', () => {
    const wing = runs.filter(r => r.wingDestructionTick !== null);
    expect(wing).toHaveLength(27);
    expect(runs.filter(r => r.completeWing)).toEqual(wing.filter(r => r.f4['co-d'] === 'ALIVE'));
    expect(runs.filter(r => r.completeWing)).toHaveLength(25);
    expect(wing.filter(r => !r.completeWing).map(r => r.seed)).toEqual([18760617, 18760637]);
  });

  it('preserves checkpoint, casualty, source and deadline evidence', () => {
    const [c1, c2, c3] = baseline.components;
    expect(item(c1, 'cp-reno-hill')).toMatchObject({
      confidence: 'HIGH', expected: '≤50 m and ±15 min', actual: '0.0 m, 42.5 min', passed: false,
    });
    expect(c2.items.slice(0, 4).map(i => [i.id, i.expected, i.actual, i.confidence, i.passed])).toEqual([
      ['us-7th-cavalry:killed', '235.0–285.0', '225', 'HIGH', false],
      ['us-7th-cavalry:wounded', '45.0–60.0', '15', 'HIGH', false],
      [coalition + ':killed', '36.0–136.0', '55', 'DISPUTED', true],
      [wounded, '160.0–160.0', '150', 'MEDIUM', false],
    ]);
    expect(saved.evidence.C2[coalition + ':killed'].references[0].bounds).toEqual({ low: 36, best: 60, high: 136 });
    expect(item(c2, 'flagship:co-c')).toMatchObject({ actual: 'DESTROYED', passed: true });
    expect(item(c3, 'co-c:DESTROYED:840').passed).toBe(false);
    expect(saved.evidence.C3['co-a:HOLDING_AT:1080'].holdingRadiusMeters).toBe(250);
    for (const id of [wounded, 'us-7th-cavalry:wounded']) {
      expect(runs.every(r => item(r.components[1], id).passed === false)).toBe(true);
    }
    expect(distribution(runs.map(r => Number(item(r.components[1], wounded).actual))))
      .toMatchObject({ min: 71, median: 192, max: 258 });
  });

  it('retains both misses and the two distinct Crow’s Nest observations', () => {
    const c4 = baseline.components[3];
    expect(included(c4).filter(i => !i.passed).map(i => [i.id, i.expected, i.actual])).toEqual([
      ['obs-custer-weir-village', 'seen', 'unseen'], ['obs-cheyenne-custer-column', 'seen', 'unseen'],
    ]);
    const exam = (id: string) => saved.evidence.C4[id].exam;
    expect(exam(herd)).toMatchObject({ minute: 60, confidence: 'MEDIUM', target: { unitId: 'pony-herd' },
      expectedObserved: true, predictedObserved: true, matched: true });
    expect(exam(haze)).toMatchObject({ minute: 300, confidence: 'MEDIUM', target: { landmarkId: 'village-s-end' },
      expectedObserved: false, predictedObserved: false, atmosphericFactor: 0.5, matched: true });
    expect(included(c4).filter(i => exam(i.id).observerPositionOverride)).toHaveLength(12);
    expect(runs.every(r => JSON.stringify(r.components[3]) === JSON.stringify(c4))).toBe(true);
  });
});

describe('D139 synthetic scorer evidence', () => {
  it('keeps the HIGH subgate despite an overall majority and high composite', () => {
    let high = 0;
    const scores = scenario.checkpoints.map(cp => {
      const hit = cp.provenance.confidence !== 'HIGH' || ++high > 2;
      const distanceMeters = hit ? 0 : cp.toleranceMeters + 1;
      return { ...cp, checkpointId: cp.id, targetMinute: cp.minute, nearestMinute: cp.minute,
        distanceMeters, timeDeltaMinutes: 0, hit };
    });
    const c1 = scoreCheckpointComponent(scenario, scores);
    expect(c1).toMatchObject({ score: 0.8, passed: false });
    const components = [c1, ...baseline.components.slice(1).map(c => ({ ...c, score: 1, passed: true }))];
    expect(weightedComposite(components)).toBeCloseTo(0.93);
    expect(verdict(c1.passed)).toBe('FAIL');
    expect(components.every(c => c.passed)).toBe(false);
  });

  // Only fields read by the casualty and destruction scorers are needed.
  const state = (count: number) => ({
    units: scenario.units.map((unit, unitIndex) => ({
      id: unit.id, unitIndex, killed: 0, endState: 'DESTROYED',
      wounded: unitIndex === scenario.units.findIndex(u => u.sideId === coalition) ? count : 0,
    })),
  } as ScoreRunInput['state']);

  it.each([159, 160, 161])('checks exact coalition wounded at %i', count => {
    expect(item(scoreCasualtyComponent(scenario, state(count)), wounded).passed).toBe(count === 160);
  });

  it('distinguishes terminal success from destruction one tick past the deadline', () => {
    const final = state(160);
    const at = (tick: number) => scoreEndStateComponent(scenario, {} as ScoreRunInput['terrain'], final, [],
      [{ sequence: 1, tick, unitId: 'co-c', type: 'unit-destroyed' }]);
    expect(item(scoreCasualtyComponent(scenario, final), 'flagship:co-c').passed).toBe(true);
    expect(item(at(1680), 'co-c:DESTROYED:840').passed).toBe(true);
    expect(item(at(1681), 'co-c:DESTROYED:840').passed).toBe(false);
  });

  it('counts expected unseen while retaining excluded and unresolved rows', () => {
    const c4 = scoreObservationComponent(scenario, [
      saved.evidence.C4[haze].exam,
      { ...saved.evidence.C4[herd].exam, predictedObserved: false, matched: false },
      { ...saved.evidence.C4['obs-custer-weir-village'].exam, scope: 'excluded-confidence', predictedObserved: undefined },
    ], new Set(['pony-herd']));
    expect(c4.items.map(i => [i.scope, i.actual, i.passed])).toEqual([
      ['included', 'unseen', true], ['excluded-provenance', 'unseen', false],
      ['excluded-confidence', 'unresolved', false],
    ]);
    expect(c4).toMatchObject({ passed: true, score: 1 });
    expect(countItems(c4.items)).toEqual({ hits: 1, total: 1 });
  });
});

describe('D139 client validation', () => {
  const bytes = (text: string) => new TextEncoder().encode(text).buffer;

  it('accepts the pinned bytes and rejects even a whitespace change before parsing', async () => {
    await expect(verifyReport(bytes(payloadBytes))).resolves.toEqual(saved);
    await expect(verifyReport(bytes(payloadBytes + ' '))).rejects.toThrow(/payload digest/);
    await expect(verifyReport(bytes('{'))).rejects.toThrow(/payload digest/);
  });

  const mutations: [string, (copy: AccuracyReport) => void][] = [
    ['schema', r => r.schemaVersion++],
    ['stream', r => r.scenarioHash = '00000000'],
    ['selected seed', r => r.selectedSeed++],
    ['duplicate seed', r => r.runs[1].seed = r.runs[0].seed],
    ['unknown seed', r => r.seeds[49]++],
    ['missing run', r => r.runs.pop()],
    ['incomplete run', r => r.runs[25].components.pop()],
    ['C5 as a campaign gate', r => {
      const components = r.runs[0].components;
      components.push({ ...components[3], id: 'C5' } as unknown as ComponentScore);
    }],
    ['active variant', r => r.provenance.variantIds.push('v-mtc-crossing')],
    ['changed input digest', r => r.provenance.inputDigest = '0'.repeat(64)],
    ['missing evidence', r => delete r.evidence.C1['cp-reno-hill']],
    ['empty source', r => r.evidence.C4[haze].references[0].sources.length = 0],
    ['missing item', r => r.runs[49].components[3].items.pop()],
    ['excluded item counted', r => r.runs[0].components[0].items[0].scope = 'excluded-confidence'],
    ['wrong gate', r => r.runs[0].components[0].passed = true],
    ['broken conjunction', r => r.runs[0].passed = true],
    ['non-finite composite', r => r.runs[0].composite = NaN],
    ['infinite score', r => r.runs[0].components[1].score = Infinity],
  ];
  it.each(mutations)('rejects %s', (_, mutate) => {
    const copy = structuredClone(saved);
    mutate(copy);
    expect(() => validateReport(copy)).toThrow(/Invalid accuracy evidence/);
  });
});

describe('D139 client presentation and selection', () => {
  const report = validateReport(saved);
  const select = (seed: number, variantIds: string[] = [], detailSeed?: number) =>
    selectReport(report, { seed, variantIds }, detailSeed);

  it('keeps the limited C5 evidence separate from the four campaign gates', () => {
    expect(C5_LABEL).toBe('Limited headless evidence · no 50-run C5 result.');
    for (const run of report.runs) {
      expect(run.components.map(c => c.id)).toEqual(['C1', 'C2', 'C3', 'C4']);
    }
  });

  it('displays scorer verdicts and the archived distribution without changing the fixture', () => {
    const { mean, median, q1, q3, min, max } = summarizeReport(report);
    expect([mean, median, q1, q3, min, max].map(percent))
      .toEqual(['52.5409', '54.7161', '48.3059', '56.6392', '43.6050', '59.4170']);
    expect(report.runs[0].components.map(c => verdict(c.passed))).toEqual(['FAIL', 'FAIL', 'FAIL', 'PASS']);
    for (const run of report.runs) {
      for (const c of run.components) {
        expect(countItems(c.items)).toEqual({ hits: hits(c), total: included(c).length });
      }
    }
    expect(saved).toEqual(JSON.parse(payloadBytes));
  });

  it('defaults details to the reference, allows only matching details and resets', () => {
    const reference = report.runs[0];
    const alternate = report.runs[25];
    expect(selectReport(report, baselineSimulationSelection()))
      .toEqual({ baseline: reference, playback: reference, detail: reference });
    expect(select(18760625)).toEqual({ baseline: reference, playback: alternate, detail: reference });
    expect(select(18760625, [], 18760625).detail).toBe(alternate);
    expect(select(18760600, [], 18760625).detail).toBe(reference);
    expect(select(18760650, [], 18760650).playback).toBeUndefined();
    for (const ids of [['v-mtc-crossing'], ['v-organized-last-stand'], ['v-mtc-crossing', 'v-organized-last-stand']]) {
      expect(select(18760625, ids, 18760625)).toEqual({ baseline: reference, playback: undefined, detail: reference });
    }
    expect(selectReport(report, baselineSimulationSelection(), alternate.seed))
      .toEqual({ baseline: reference, playback: reference, detail: reference });
  });

  it('discards out-of-order successes, stale errors and completions after close', async () => {
    const sequence = createRequestSequence();
    const pending: ((response: Response) => void)[] = [];
    const request = vi.fn(() => new Promise<Response>(resolve => pending.push(resolve)));
    vi.stubGlobal('fetch', request);
    const shown: (number | string)[] = [];
    async function open(seed: number) {
      const token = sequence.begin();
      try {
        const data = await fetchReport();
        if (sequence.isCurrent(token)) shown.push(selectReport(data, { seed, variantIds: [] }).playback!.seed);
      } catch {
        if (sequence.isCurrent(token)) shown.push('unavailable');
      }
    }
    try {
      const stale = open(18760600);
      const failure = open(18760601);
      const retry = open(18760625);
      expect(request).toHaveBeenCalledWith('/accuracy/d139.json?v=' + pin.payloadSha256,
        expect.objectContaining({ mode: 'same-origin', cache: 'no-store' }));
      pending[2](new Response(payloadBytes));
      await retry;
      pending[1](new Response(null, { status: 404 }));
      pending[0](new Response(payloadBytes));
      await Promise.all([stale, failure]);
      const closed = open(18760602);
      sequence.cancel();
      pending[3](new Response(payloadBytes));
      await closed;
      expect(shown).toEqual([18760625]);
      const missing = open(18760600);
      pending[4](new Response(null, { status: 404 }));
      await missing;
      expect(shown).toEqual([18760625, 'unavailable']);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
