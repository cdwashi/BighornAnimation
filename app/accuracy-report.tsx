'use client';

import { memo, useRef, useState, type KeyboardEvent } from 'react';
import pin from './lib/accuracy-pin.json';
import {
  C5_LABEL, countItems, createRequestSequence, distribution, fetchReport, selectReport, summarizeReport, verdict,
  type AccuracyReport, type Component, type Evidence, type Item, type Run,
} from './lib/accuracy-report';
import type { SimulationSelection } from './lib/variants-panel';

const title = 'Accuracy report card';
const percent = (fraction: number) => Number((fraction * 100).toFixed(1)) + '%';
const composite = (fraction: number) => (fraction * 100).toFixed(4) + '%';
const clockAt = (minute: number) =>
  String(3 + Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0');

function tally(items: Item[], rate = false) {
  const { hits, total } = countItems(items);
  return hits + '/' + total + (rate && total ? ' (' + percent(hits / total) + ')' : '');
}

function Verdict({ passed }: { passed: boolean }) {
  return <strong className={passed ? 'accuracy-pass' : 'accuracy-fail'}>{verdict(passed)}</strong>;
}

function containFocus(event: KeyboardEvent<HTMLDialogElement>) {
  event.stopPropagation();
  if (event.key !== 'Tab') return;
  // The browser makes the page inert, but tabbing past either end can still enter browser chrome.
  const controls = [...event.currentTarget.querySelectorAll<HTMLElement>('button, select, summary, [tabindex="0"]')]
    .filter(el => el.getClientRects().length);
  const first = controls[0];
  const last = controls.at(-1)!;
  if (event.shiftKey && (event.target === first || event.target === event.currentTarget.querySelector('h2'))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && event.target === last) {
    event.preventDefault();
    first.focus();
  }
}

interface CardProps {
  selection: SimulationSelection;
  variants: readonly { id: string; label: string }[];
  clock: string;
}

export function AccuracyReportCard({ selection, variants, clock }: CardProps) {
  const opener = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const requests = useRef(createRequestSequence());
  const [report, setReport] = useState<AccuracyReport>();
  const [status, setStatus] = useState<'closed' | 'loading' | 'error' | 'ready'>('closed');

  async function load() {
    heading.current?.focus();
    const token = requests.current.begin();
    setStatus('loading');
    try {
      const verified = await fetchReport();
      if (!requests.current.isCurrent(token) || !dialog.current?.open) return;
      setReport(verified);
      setStatus('ready');
    } catch {
      if (!requests.current.isCurrent(token) || !dialog.current?.open) return;
      setReport(undefined);
      setStatus('error');
    }
  }

  function open() {
    dialog.current!.showModal();
    body.current!.scrollTop = 0;
    heading.current!.focus();
    if (report) setStatus('ready');
    else void load();
  }

  function close() {
    requests.current.cancel();
    setStatus('closed');
    dialog.current?.close();
    opener.current?.focus({ preventScroll: true });
  }

  const ready = status === 'ready' && report;
  const playback = ready ? selectReport(ready, selection).playback : undefined;
  return (
    <>
      <button type="button" className="accuracy-open" ref={opener} aria-haspopup="dialog" onClick={open}>
        {title}
      </button>
      <dialog
        className="accuracy" ref={dialog} aria-labelledby="accuracy-title"
        onKeyDown={containFocus} onWheel={event => event.stopPropagation()}
        onCancel={event => { event.preventDefault(); close(); }}
      >
        <div className="accuracy-heading">
          <h2 ref={heading} id="accuracy-title" tabIndex={-1}>{title}</h2>
          <button type="button" onClick={close}>Close</button>
        </div>
        <div className="accuracy-body" ref={body} tabIndex={0} role="group" aria-label="Report contents">
          <section aria-label="Playback" className="accuracy-playback">
            <h3>Playback</h3>
            <p>
              <span aria-live="polite">Seed {selection.seed}{!selection.variantIds.length && ' · No variants'}</span>
              {' · '}<time>{clock}</time>
              {playback && <> · Headless full-day composite {composite(playback.composite)}</>}
            </p>
            {selection.variantIds.length > 0 && (
              <>
                <p><strong>Variant playback · no matching headless score in this campaign</strong></p>
                <ul aria-live="polite">{variants.map(v => <li key={v.id}>{v.label} ({v.id})</li>)}</ul>
              </>
            )}
          </section>
          <div role="status" aria-live="polite">
            {status === 'loading' && <p>Verifying the headless reference…</p>}
            {status === 'error' && <p>Accuracy report unavailable. The reference data could not be verified.</p>}
          </div>
          {status === 'error' && <button type="button" onClick={load}>Retry</button>}
          {ready && <Report report={ready} selection={selection} />}
        </div>
      </dialog>
    </>
  );
}

const Report = memo(function Report({ report, selection }: {
  report: AccuracyReport; selection: SimulationSelection;
}) {
  const { baseline, playback } = selectReport(report, selection);
  const { runs, seeds } = report;
  const together = runs.filter(run => run.passed).length;
  return (
    <>
      <section aria-label="Selected baseline" className="accuracy-baseline">
        <h3>Selected baseline</h3>
        <p>Little Bighorn · Seed {baseline.seed} · Unmodified headless run · End of day, 21:00</p>
        <p>
          <strong>{baseline.passed ? 'Calibration criteria met.' : 'Calibration criteria unmet.'}</strong>{' '}
          {baseline.components.map(c => <span key={c.id}>{c.id} <Verdict passed={c.passed} />{' '}</span>)}
        </p>
        <p><strong>{together} of {runs.length}</strong> registered runs passed C1–C4 together.</p>
        <p className="accuracy-warning">Individual unit outcomes may differ in the browser.
          The headless run is the authoritative reference. Moving the clock leaves these scores unchanged.</p>
      </section>
      <section aria-label="Gate results">
        <h3>Gate results</h3>
        <p>Selected baseline and passing runs across seeds {seeds[0]}–{seeds.at(-1)}.</p>
        {baseline.components.map((c, i) => (
          <GateRow key={c.id} component={c} passed={c.passed}
            count={runs.filter(r => r.components[i].passed).length} total={runs.length} />
        ))}
        <GateRow count={together} total={runs.length} passed={baseline.passed} />
        <h4>C5 · Identical runs for the same seed, scenario and parameters</h4>
        <p><strong>{C5_LABEL}</strong> Prior checks as of 12 December 2026 include F1 in
          {' '}<code>engine/tests/m4a-gates.test.ts</code>, which compares final state hashes for two headless
          runs of seed 18760625 at tick 2160. D134 §3 compares endpoint rosters for seed 18760600.
          Neither checks every history or establishes browser parity. Different seeds and repeat report
          generation cannot supply a C5 frequency.</p>
      </section>
      <Distribution report={report} baseline={baseline} playback={playback} />
      <Nest report={report} />
      <ItemDetails report={report} selection={selection} />
      <section aria-label="Limits">
        <h3>Limits</h3>
        <p>Some claims still await primary-source checks (O5). Confidence rates the historical
          evidence. HIGH, MEDIUM and LOW describe its support. DISPUTED marks disagreement between
          sources. A well-documented account can still have weak corroboration. Variation across
          seeds measures a different uncertainty, how much outcomes change within this model.</p>
        <p>Units can share a point. Terminal positions lack historical calibration. Rules differ
          in how they define nearby units (D118). Contact order and stopping positions can change
          outcomes at finer scales than the sources establish (D119–120).</p>
        <h4>Recorded comparison · D134</h4>
        <p>In the 9–12 December 2026 checks at 21:00 on seed 18760600
          with <code>v-organized-last-stand</code>, the browser showed
          5 destroyed units. Direct and save/load headless runs each showed 6. The difference was
          <code> co-d</code>. The cause is unknown. This was a separate check. The roster shows live
          playback. Full parity is deferred to v2.</p>
      </section>
      <Provenance report={report} />
    </>
  );
});

const criteria = {
  C1: 'Within both distance and time tolerances for ≥70% of HIGH and ≥50% overall.',
  C2: 'Killed and wounded on both sides within inclusive bounds and every flagship end state exact.',
  C3: 'Every HIGH end state reached by its specified minute.',
  C4: '≥80% of HIGH and MEDIUM observations match, including expected non-sightings.',
};

function GateRow({ component: c, count, total, passed }: {
  component?: Component; count: number; total: number; passed: boolean;
}) {
  return (
    <dl className={c ? 'accuracy-gate' : 'accuracy-gate accuracy-together'}>
      <div>
        <dt>{c ? c.id + ' · ' + c.label : 'All four gates'}</dt>
        <dd>{c ? criteria[c.id] : 'Passed in the same run.'}</dd>
      </div>
      <div>
        <dt>Baseline</dt>
        <dd>
          <Verdict passed={passed} />
          {c?.id === 'C1' && <> · HIGH {tally(c.items.filter(item => item.confidence === 'HIGH'), true)}
            <br />Overall {tally(c.items, true)}</>}
          {c && c.id !== 'C1' && <> · {tally(c.items, c.id === 'C4')}</>}
        </dd>
      </div>
      <div><dt>Runs passing</dt><dd>{count}/{total} ({percent(count / total)})</dd></div>
    </dl>
  );
}

function Distribution({ report, baseline, playback }: { report: AccuracyReport; baseline: Run; playback?: Run }) {
  const { runs } = report;
  const summary = summarizeReport(report);
  const destroyed = runs.filter(run => run.wingDestructionTick !== null);
  const extraLoss = destroyed.filter(run => run.f4['co-d'] === 'DESTROYED');
  const wounded = runs.map(r => r.components[1].items.filter(item => item.id.endsWith(':wounded')));
  const coalition = distribution(wounded.map(pair =>
    Number(pair.find(item => item.id === 'lakota-cheyenne-coalition:wounded')!.actual)));
  const misses = wounded.filter(pair => pair.every(item => !item.passed)).length;
  return (
    <section aria-label="Distribution">
      <h3>Distribution · {runs.length} registered headless runs</h3>
      <dl className="accuracy-stats">
        <div><dt>Selected</dt><dd>{composite(baseline.composite)}</dd></div>
        <div><dt>Mean</dt><dd>{composite(summary.mean)}</dd></div>
        <div><dt>Median</dt><dd>{composite(summary.median)}</dd></div>
        <div><dt>Middle half</dt><dd>{composite(summary.q1)}–{composite(summary.q3)}</dd></div>
        <div><dt>Range</dt><dd>{composite(summary.min)}–{composite(summary.max)}</dd></div>
      </dl>
      <p>The composite weights {baseline.components.map(c => c.id + ' ' + percent(c.weight)).join(', ')}.
        C1 contributes its overall rate. This summary has no passing mark. The sample describes
        this model and input set. It gives no probability of historical accuracy or confidence
        interval for history.</p>
      <h4>Where runs differ</h4>
      <p>Included hits by gate · {baseline.components.map((c, i) => {
        const hits = runs.map(r => countItems(r.components[i].items).hits);
        return c.id + ' ' + Math.min(...hits) + '–' + Math.max(...hits) + '/' + countItems(c.items).total;
      }).join(', ')}.</p>
      <p>Both wounded targets miss in {misses}/{runs.length} runs. Coalition wounded range
        from {coalition.min} to {coalition.max}, with a median of {coalition.median}.</p>
      <p>Companies C, E, F, I and L are all destroyed in <strong>{destroyed.length}/{runs.length}</strong> runs.
        F4 also requires D alive, giving <strong>{runs.filter(run => run.completeWing).length}/{runs.length}</strong>.
        Seeds {extraLoss.map(run => run.seed).join(' and ')} lose D too. Neither count replaces C2 or C3.</p>
      <details>
        <summary>All {runs.length} seeds in registration order</summary>
        {runs.map(run => (
          <dl key={run.seed} className="accuracy-run" aria-current={run === playback ? 'true' : undefined}>
            <div>
              <dt>Seed {run.seed}</dt>
              <dd>{run === baseline && 'Baseline '}{run === playback && 'Playback'}</dd>
            </div>
            {run.components.map(c => (
              <div key={c.id}><dt>{c.id}</dt><dd><Verdict passed={c.passed} /> {tally(c.items)}</dd></div>
            ))}
            <div><dt>All four</dt><dd><Verdict passed={run.passed} /></dd></div>
            <div><dt>Composite</dt><dd>{composite(run.composite)}</dd></div>
          </dl>
        ))}
      </details>
    </section>
  );
}

function Nest({ report }: { report: AccuracyReport }) {
  const observations = report.evidence.C4;
  const herd = observations['obs-scouts-pony-herd'].exam!;
  const haze = observations['obs-custer-crows-nest-haze'].exam!;
  const exams = Object.values(observations);
  const prediction = (seen: boolean | null) => seen === null ? 'The prediction is unresolved'
    : seen ? 'The model predicts the sighting' : 'The model predicts no sighting';
  return (
    <section className="accuracy-nest" aria-label="Crow’s Nest">
      <h3>Crow’s Nest · Two C4 observations</h3>
      <p><strong>{clockAt(herd.minute)} · {herd.confidence}</strong> The scouts saw the pony herd.
        {' '}{prediction(herd.predictedObserved)}.</p>
      <p><strong>{clockAt(haze.minute)} · {haze.confidence}</strong> Custer could not see the village
        through the haze. {prediction(haze.predictedObserved)} with the atmospheric factor set to
        {' '}{haze.atmosphericFactor}.</p>
      <p><strong>{herd.matched && haze.matched ? 'Both tests pass.' : 'The two tests do not both pass.'}</strong>{' '}
        Both already count in C4. The Nest and herd lie outside the rendered frame,
        so the report explains the observations without a map jump or point-of-view reenactment.</p>
      <p>The exam uses recorded observer positions for {exams.filter(e => e.exam!.observerPositionOverride).length}/{exams.length} events.
        The point-of-view markers do not supply exam inputs. All {report.runs.length} rows reuse
        the same movement-only exam.</p>
    </section>
  );
}

function ItemDetails({ report, selection }: { report: AccuracyReport; selection: SimulationSelection }) {
  const [seed, setSeed] = useState(report.selectedSeed);
  const { baseline, detail, playback } = selectReport(report, selection, seed);
  return (
    <section aria-label="Item details">
      <h3>Item details</h3>
      {playback && playback !== baseline && (
        <label className="accuracy-choice">
          Detail seed
          <select value={detail.seed} onChange={event => setSeed(Number(event.target.value))}>
            <option value={baseline.seed}>{baseline.seed} · Baseline</option>
            <option value={playback.seed}>{playback.seed} · Playback</option>
          </select>
        </label>
      )}
      <p role="status">Headless seed {detail.seed} · {detail === baseline ? 'Selected baseline' : 'Playback reference'}
        {' '}· Composite {composite(detail.composite)}</p>
      <p>Minutes start at 03:00. Each count shows hits among included items.</p>
      {detail.components.map(c => (
        <details key={c.id}>
          <summary>{c.id} · {c.label} · <Verdict passed={c.passed} /> · {tally(c.items)}</summary>
          {c.id === 'C1' && <p>Distance and time refer to the same nearest sample.
            Positive times are late and negative times are early.</p>}
          {c.id === 'C2' && <p>Flagship tests use the final state at 21:00.
            C3 separately tests the deadline for each company.</p>}
          {c.items.map(item => (
            <ItemRow key={item.id} item={item} evidence={report.evidence[c.id][item.id]} />
          ))}
        </details>
      ))}
    </section>
  );
}

function ItemRow({ item, evidence }: { item: Item; evidence: Evidence }) {
  const { references, minute, exam, assertionId, byMinute, holdingRadiusMeters } = evidence;
  const killed = item.id === 'lakota-cheyenne-coalition:killed';
  const wounded = item.id === 'lakota-cheyenne-coalition:wounded';
  const bounds = references[0].bounds;
  const checkpoint = item.id.startsWith('cp-');
  const casualty = item.id.endsWith(':killed') || item.id.endsWith(':wounded');
  return (
    <article className="accuracy-item">
      <h4>
        <span className={item.passed ? 'accuracy-pass' : 'accuracy-fail'}>{item.passed ? 'HIT' : 'MISS'}</span>
        {' · '}{item.label}
      </h4>
      <p><code>{item.id}</code> · {item.confidence} · {item.scope === 'included' ? 'Included' : (
        <><strong>Excluded from gate</strong> · {item.scope === 'excluded-confidence'
          ? 'Confidence outside criterion' : 'Source provenance excludes this item'}</>
      )}</p>
      <dl className="accuracy-values">
        <div>
          <dt>Expected</dt>
          <dd>
            {wounded && bounds ? 'Exactly ' + bounds.best : casualty ? item.expected.replaceAll('.0', '') : item.expected}
            {minute !== undefined && ' at ' + clockAt(minute)}
            {byMinute !== undefined && ' (' + clockAt(byMinute) + ')'}
            {holdingRadiusMeters && ' · ' + evidence.landmarkId + ' within ' + holdingRadiusMeters + ' m (model radius)'}
            {exam && ' at ' + clockAt(exam.minute)}
          </dd>
        </div>
        <div>
          <dt>Headless actual</dt>
          <dd>{checkpoint && 'Nearest sample · '}{item.actual}</dd>
        </div>
      </dl>
      {assertionId && <p>Related deadline in C3 · <code>{assertionId}</code></p>}
      {killed && bounds && <p>{bounds.low} from listings by name (secondary relay),
        {' '}{bounds.best} best estimate from Red Horse pictographs, {bounds.high} from Red Horse testimony.</p>}
      {wounded && bounds && <p>Bounds are unavailable. MEDIUM rates the sole located source.
        The same Red Horse testimony supplies the high figure for deaths and the wounded
        figure of {bounds.best}. Corroboration is weak.</p>}
      <details className="accuracy-source">
        <summary>Source evidence for {item.label}</summary>
        {exam && <p>{exam.target.description} · {exam.resolutionNote} · Atmospheric factor {exam.atmosphericFactor}.
          {exam.failingFactor && ' ' + exam.failingFactor}</p>}
        {references.map(ref => (
          <div key={ref.path}>
            <p><code>scenario.json · {ref.path}</code> · {ref.confidence}</p>
            {ref.bounds && !wounded && <p>Low {ref.bounds.low} · Best {ref.bounds.best} · High {ref.bounds.high}</p>}
            <ul>
              {ref.sources.map((source, index) => (
                <li key={index}>
                  <strong>{source.key}</strong> · {source.citation}{source.locus && ' · ' + source.locus}
                </li>
              ))}
            </ul>
            {ref.note && <p>{ref.note}</p>}
          </div>
        ))}
      </details>
    </article>
  );
}

function Provenance({ report }: { report: AccuracyReport }) {
  const p = report.provenance;
  return (
    <section aria-label="Provenance">
      <h3>Provenance</h3>
      <p>{report.scenarioId} · Content stream <code>{report.scenarioHash}</code> · Reference
        revision <code>{p.referenceRevision}</code> · Campaign {p.campaignId} · Generator v{p.generatorVersion}</p>
      <p>D80 selected seed {report.selectedSeed} from {report.runs.length} registered runs.
        All use {p.parameterMode} parameters and no variants, from 03:00 to 21:00
        ({p.endTick} ticks of {p.tickSeconds} seconds). The {p.examMode} exam uses seed {p.examSeed} with combat disabled.</p>
      <p>To reproduce the comparison, compile the engine with <code>tsc -p tsconfig.engine.json</code>,
        then run <code>node scripts/d139-accuracy.mjs --verify</code> from the project root.</p>
      <details>
        <summary>SHA-256 hashes</summary>
        <dl className="accuracy-hashes">
          <div><dt>Payload</dt><dd><code>{pin.payloadSha256}</code></dd></div>
          <div><dt>Combined inputs</dt><dd><code>{p.inputDigest}</code></dd></div>
          {Object.entries(p.inputHashes).map(([path, hash]) => (
            <div key={path}><dt>{path}</dt><dd><code>{hash}</code></dd></div>
          ))}
        </dl>
      </details>
    </section>
  );
}
