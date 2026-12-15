'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import scenarioData from '../data/scenarios/little-bighorn-1876/scenario.json';
import { minuteToTick } from '../engine/src/clock';
import type { SimEvent } from '../engine/src/events';
import type { SpottingEvent } from '../engine/src/spotting';
import type { SimState } from '../engine/src/state';
import type { Scenario } from '../src/schema/scenario-schema';
import { AccuracyReportCard } from './accuracy-report';
import { BattleMap } from './battle-map';
import {
  buildCombatTimelineTicks,
  buildLossSummary,
  effectivePlaybackSpeed,
  ENGAGEMENT_SPEED_CAP,
  unitMarkerTreatment,
} from './lib/combat-ui';
import {
  buildDecisionIndex,
  buildEngagementIndex,
  buildObservationIndex,
  decisionKindLabel,
  formatIndexClock,
} from './lib/decision-index';
import { interpolateState, sliderFromSpeed, speedFromSlider } from './lib/map-interactions';
import { PlaybackSession, type PlaybackRun } from './lib/playback-session';
import { viewshedPresetEnabled } from './lib/pov-controls';
import type { WorkerRequest, WorkerResponse } from './lib/sim-messages';
import {
  baselineSimulationSelection,
  COMMITTED_SEEDS,
  deriveExcludedVariantIds,
  toggleVariantId,
  type SimulationSelection,
} from './lib/variants-panel';
import {
  advanceViewshedTransition,
  receiveViewshedFrame,
  type ViewshedTransition,
} from './lib/viewshed-presentation';

const baseline = scenarioData as unknown as Scenario;
const emptyEvents: SimEvent[] = [];
const emptySpots: SpottingEvent[] = [];
const categories = ['Decisions', 'Engagements', 'Observations'] as const;
const initialTick = 760 * 2;
const endTick = 18 * 60 * 2;

export function BattleView() {
  const workerRef = useRef<Worker>();
  const sessionRef = useRef(new PlaybackSession());
  const playingRef = useRef(false);
  const transitionRef = useRef<{ from: SimState; to: SimState; started: number }>();
  const viewshedTransitionRef = useRef<ViewshedTransition>();
  const viewshedEnabledRef = useRef(false);
  const selectedLeaderRef = useRef('');
  const decisionListRef = useRef<HTMLOListElement>(null);
  const [run, setRun] = useState<PlaybackRun>();
  const [requestedTick, setRequestedTick] = useState(initialTick);
  const [renderState, setRenderState] = useState<SimState>();
  const [selectedLeader, setSelectedLeader] = useState('');
  const [mode, setMode] = useState<'reality' | 'belief' | 'split'>('reality');
  const [viewshedTransition, setViewshedTransition] = useState<ViewshedTransition>();
  const [viewshedEnabled, setViewshedEnabled] = useState(false);
  const [railOpen, setRailOpen] = useState(true);
  const [indexOpen, setIndexOpen] = useState(false);
  const [lossesOpen, setLossesOpen] = useState(false);
  const [parametersOpen, setParametersOpen] = useState(true);
  const [category, setCategory] = useState<typeof categories[number]>('Decisions');
  const [selectedEvent, setSelectedEvent] = useState('');
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(4);
  const [error, setError] = useState('');
  const [simulationSelection, setSimulationSelection] = useState<SimulationSelection>(
    baselineSimulationSelection,
  );
  const {
    runId, scenario = baseline, state, events = emptyEvents, spottingEvents = emptySpots, runMilliseconds,
  } = run ?? {};
  const mapState = playing && renderState ? renderState : state;
  const destroyedUnits = (mapState?.units ?? [])
    .filter((unit) => unitMarkerTreatment(unit).terminal)
    .map((unit) => scenario.units[unit.unitIndex]);
  const currentTick = state?.tick;
  const playbackTime = formatIndexClock(scenario, currentTick ?? requestedTick);
  const effectiveSpeed = effectivePlaybackSpeed(speed, state?.engagementActive ?? false);

  useEffect(() => {
    const parameters = new URLSearchParams(window.location.search);
    const presetLeader = parameters.get('leader');
    const presetMode = parameters.get('mode');
    const cookePreset = parameters.get('index') === 'cooke';
    const renoPreset = parameters.get('scene') === 'reno-1620';
    const fordPreset = parameters.get('scene') === 'ford-a';
    const urlTick = parameters.has('tick') ? Number(parameters.get('tick')) : Number.NaN;
    const cookeMinute = baseline.orders.find((order) => order.id === 'martini-msg')?.issuedAtMinute;
    const tick = Number.isFinite(urlTick)
      ? Math.max(0, Math.min(endTick, Math.round(urlTick)))
      : cookePreset && cookeMinute !== undefined
      ? minuteToTick(cookeMinute, baseline.clock.tickSeconds)
      : renoPreset ? 1600 : fordPreset ? 1360 : initialTick;
    queueMicrotask(() => {
      setRequestedTick(tick);
      setViewshedEnabled(viewshedPresetEnabled(parameters));
      if (presetLeader && baseline.leaders.some((leader) => leader.id === presetLeader)) {
        setSelectedLeader(presetLeader);
      }
      if (presetMode === 'belief' || presetMode === 'split' || presetMode === 'reality') {
        setMode(presetMode);
      }
      if (cookePreset) {
        setIndexOpen(true);
        setSelectedEvent('order:martini-msg');
        setSelectedLeader('custer');
        setMode('belief');
      }
      if (renoPreset) {
        setSelectedLeader('reno');
        setMode('belief');
      }
      if (fordPreset) {
        setSelectedLeader('reno');
        setMode('reality');
      }
      if (parameters.get('rail') === 'closed') setRailOpen(false);
      if (parameters.get('losses') === 'open') setLossesOpen(true);
      if (parameters.get('parameters') === 'collapsed') setParametersOpen(false);
    });
    const worker = new Worker(new URL('./sim-worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    const session = sessionRef.current;
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const message = event.data;
      const previous = session.current?.state;
      if (!session.accept(message)) return;
      if (message.type === 'ready') {
        setRun(message);
        if (selectedLeaderRef.current &&
          !message.scenario.leaders.some((leader) => leader.id === selectedLeaderRef.current)) {
          setSelectedLeader('');
          setMode('reality');
          setViewshedEnabled(false);
        }
      } else if (message.type === 'state') {
        setRun(session.current);
        setRequestedTick(message.state.tick);
        if (playingRef.current && previous) {
          setRenderState(previous);
          transitionRef.current = { from: previous, to: message.state, started: performance.now() };
        } else {
          transitionRef.current = undefined;
          setRenderState(undefined);
        }
      } else if (message.type === 'viewshed') {
        if (!viewshedEnabledRef.current || message.leaderId !== selectedLeaderRef.current) return;
        const next = receiveViewshedFrame(
          viewshedTransitionRef.current,
          message,
          performance.now(),
        );
        viewshedTransitionRef.current = next;
        setViewshedTransition(next);
      } else {
        playingRef.current = false;
        setPlaying(false);
        setError(message.message);
        if (message.requestId !== undefined && session.current) {
          setRequestedTick(session.current.state.tick);
        }
      }
    };
    worker.postMessage(session.begin(baselineSimulationSelection(), tick));
    return () => worker.terminate();
  }, []);

  useEffect(() => {
    viewshedEnabledRef.current = viewshedEnabled;
    selectedLeaderRef.current = selectedLeader;
    const transition = viewshedTransitionRef.current;
    if (!viewshedEnabled || !selectedLeader ||
      transition?.current.leaderId !== selectedLeader) {
      viewshedTransitionRef.current = undefined;
      queueMicrotask(() => setViewshedTransition(undefined));
    }
  }, [selectedLeader, viewshedEnabled]);

  useEffect(() => {
    playingRef.current = playing;
    if (!playing) {
      transitionRef.current = undefined;
      queueMicrotask(() => setRenderState(undefined));
    }
  }, [playing]);

  useEffect(() => {
    let frame = 0;
    const render = (now: number) => {
      const transition = transitionRef.current;
      if (transition) {
        const fraction = Math.min(1, (now - transition.started) / 250);
        setRenderState(interpolateState(transition.from, transition.to, fraction));
        if (fraction >= 1) transitionRef.current = undefined;
      }
      const lighting = viewshedTransitionRef.current;
      if (lighting?.previous) {
        const advanced = advanceViewshedTransition(lighting, now);
        viewshedTransitionRef.current = advanced;
        setViewshedTransition(advanced);
      }
      frame = window.requestAnimationFrame(render);
    };
    frame = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!viewshedEnabled || !selectedLeader || runId === undefined) return;
    workerRef.current?.postMessage({
      type: 'viewshed', runId, leaderId: selectedLeader, atmosphericFactor: 1,
    } satisfies WorkerRequest);
  }, [currentTick, runId, selectedLeader, viewshedEnabled]);

  useEffect(() => {
    if (!playing || !state) return;
    const timer = window.setInterval(() => {
      if (!playingRef.current) return;
      const next = Math.min(endTick, Math.max(
        state.tick + 1,
        Math.round(state.tick + effectiveSpeed),
      ));
      const request = sessionRef.current.move('advance', next);
      if (!request) return;
      workerRef.current?.postMessage(request);
      if (next === endTick) setPlaying(false);
    }, 250);
    return () => window.clearInterval(timer);
  }, [effectiveSpeed, playing, state]);

  const entries = useMemo(() => {
    if (runId === undefined) return [];
    switch (category) {
      case 'Decisions': return buildDecisionIndex(scenario, events);
      case 'Engagements': return buildEngagementIndex(scenario, events);
      case 'Observations': return buildObservationIndex(scenario);
    }
  }, [category, events, runId, scenario]);
  const lossSummary = useMemo(() => state
    ? buildLossSummary(scenario, state)
    : { units: [], sides: [], total: 0 }, [scenario, state]);
  const excludedVariantIds = useMemo(() => deriveExcludedVariantIds(
    baseline.variants,
    simulationSelection.variantIds,
  ), [simulationSelection.variantIds]);
  const activeVariants = useMemo(() => baseline.variants.filter((variant) =>
    simulationSelection.variantIds.includes(variant.id)), [simulationSelection.variantIds]);

  useEffect(() => {
    if (!indexOpen || !selectedEvent) return;
    decisionListRef.current
      ?.querySelector<HTMLElement>('[aria-current="true"]')
      ?.scrollIntoView({ block: 'center' });
  }, [entries, indexOpen, railOpen, selectedEvent]);

  const timelineTicks = useMemo(() => {
    if (runId === undefined) return [];
    const kinds = new Map<number, 'order' | 'spot' | 'camp'>();
    scenario.orders.forEach((order) =>
      kinds.set(minuteToTick(order.issuedAtMinute, scenario.clock.tickSeconds), 'order'));
    spottingEvents.forEach((event) => kinds.set(event.tick, 'spot'));
    events.filter((event) => event.type === 'camp-defense-activated')
      .forEach((event) => kinds.set(event.tick, 'camp'));
    return [
      ...[...kinds.entries()].map(([tick, kind]) => ({ id: `${kind}:${tick}`, tick, kind })),
      ...buildCombatTimelineTicks(events),
    ];
  }, [events, runId, scenario, spottingEvents]);

  const seek = (tick: number, eventId = '') => {
    const request = sessionRef.current.move('seek', tick);
    if (!request) return;
    playingRef.current = false;
    transitionRef.current = undefined;
    setPlaying(false);
    setSelectedEvent(eventId);
    setRequestedTick(tick);
    workerRef.current?.postMessage(request);
  };
  const selectMode = (nextMode: typeof mode) => {
    if (!selectedLeader && nextMode !== 'reality') setSelectedLeader('custer');
    setMode(nextMode);
  };
  const rerunSimulation = (next: SimulationSelection) => {
    const request = sessionRef.current.begin(next);
    setSimulationSelection(next);
    setPlaying(false);
    playingRef.current = false;
    transitionRef.current = undefined;
    viewshedTransitionRef.current = undefined;
    setRun(undefined);
    setRequestedTick(request.tick);
    setRenderState(undefined);
    setViewshedTransition(undefined);
    setSelectedEvent('');
    setError('');
    workerRef.current?.postMessage(request);
  };

  return (
    <main className="battle-shell">
      <BattleMap
        runId={runId}
        scenario={scenario}
        state={mapState}
        events={events}
        leaderId={selectedLeader}
        mode={mode}
        viewshedEnabled={Boolean(run && viewshedEnabled && selectedLeader)}
        viewshed={viewshedTransition}
        railOpen={railOpen}
        lossesOpen={lossesOpen}
        parametersOpen={parametersOpen}
      />

      <aside className={`losses-panel${lossesOpen ? ' open' : ''}`} aria-label="losses">
        <button
          type="button"
          className="losses-heading"
          aria-expanded={lossesOpen}
          onClick={() => setLossesOpen((open) => !open)}
        >
          <span>losses</span>
          <b>{run ? lossSummary.total : '…'}</b>
          <i>{lossesOpen ? '−' : '+'}</i>
        </button>
        {lossesOpen && (
          <div className="losses-body" role="region" aria-label="Losses by side and unit" tabIndex={0}>
            <div className="loss-side-totals">
              {lossSummary.sides.map((side) => (
                <p key={side.sideId} data-side-id={side.sideId}>
                  <span>{side.sideName}</span>
                  <b>{side.losses}</b>
                  <span className="loss-split">
                    <span className="loss-killed">{side.killed}</span> killed ·{' '}
                    <span className="loss-wounded">{side.wounded}</span> wounded
                  </span>
                </p>
              ))}
            </div>
            <table aria-label="Unit losses">
              <thead>
                <tr>
                  <th scope="col">Unit</th><th scope="col">Losses</th>
                  <th scope="col">Killed</th><th scope="col">Wounded</th>
                </tr>
              </thead>
              <tbody>
                {lossSummary.units.map((unit) => (
                  <tr key={unit.unitId} data-unit-id={unit.unitId}>
                    <th scope="row">{unit.unitName}</th>
                    <td>{unit.losses}</td>
                    <td>{unit.killed}</td>
                    <td>{unit.wounded}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </aside>

      <aside
        id="parameters-panel"
        className="parameters-panel"
        aria-label="Simulation parameters"
        hidden={!parametersOpen}
      >
        <header>
          <div>
            <p>MEASURED WORLDS</p>
            <h2>Simulation parameters</h2>
          </div>
          <AccuracyReportCard
            selection={simulationSelection}
            variants={activeVariants}
            clock={playbackTime}
          />
        </header>
        <div className="parameter-summary">
          <label htmlFor="simulation-seed">
            <span>Seed</span>
            <select
              id="simulation-seed"
              value={simulationSelection.seed}
              onChange={(event) => rerunSimulation({
                ...simulationSelection,
                seed: Number(event.target.value),
              })}
            >
              {COMMITTED_SEEDS.map((seed) => (
                <option key={seed} value={seed}>{seed}</option>
              ))}
            </select>
          </label>
          <div className="active-variants" aria-live="polite">
            <span>Active variants</span>
            <b>{activeVariants.length === 0
              ? 'Baseline · none'
              : activeVariants.map((variant) => variant.label).join('; ')}</b>
          </div>
        </div>
        <p
          className="destroyed-roster"
          data-destroyed-count={destroyedUnits.length}
          data-destroyed-ids={destroyedUnits.map((unit) => unit.id).join(',')}
          aria-live="polite"
        >
          Destroyed: {run
            ? `${destroyedUnits.map((unit) => unit.name).join(', ') || 'none'} (${destroyedUnits.length})`
            : 'pending'}
        </p>
        <p id="destroyed-roster-note" className="roster-note" role="note">
          Individual unit outcomes may differ in the browser. The headless engine run is the
          authoritative reference; full browser/headless parity is planned for v2.
        </p>
        <fieldset className="variant-options">
          <legend>Scenario variants</legend>
          {baseline.variants.map((variant) => {
            const checked = simulationSelection.variantIds.includes(variant.id);
            return (
              <label key={variant.id} className="variant-option">
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={excludedVariantIds.has(variant.id)}
                  onChange={(event) => rerunSimulation({
                    ...simulationSelection,
                    variantIds: toggleVariantId(
                      baseline.variants,
                      simulationSelection.variantIds,
                      variant.id,
                      event.target.checked,
                    ),
                  })}
                />
                <span>
                  <strong>{variant.label}</strong>
                  <small>{variant.description}</small>
                  <em>Proponents: {variant.proponents}</em>
                </span>
              </label>
            );
          })}
        </fieldset>
        <button
          type="button"
          className="reset-baseline"
          onClick={() => rerunSimulation(baselineSimulationSelection())}
        >
          Reset to baseline
        </button>
      </aside>
      <button
        className="parameters-tab"
        type="button"
        aria-controls="parameters-panel"
        aria-expanded={parametersOpen}
        aria-label={parametersOpen ? 'Collapse parameters' : 'Open parameters'}
        onClick={() => setParametersOpen((open) => !open)}
      >
        {parametersOpen ? '›' : '‹'}
      </button>

      <button
        className="rail-tab"
        type="button"
        aria-expanded={railOpen}
        aria-label={railOpen ? 'Collapse controls' : 'Open controls'}
        onClick={() => setRailOpen((open) => !open)}
      >
        {railOpen ? '‹' : '›'}
      </button>

      {railOpen && (
        <aside className="left-rail" aria-label="Point of view and decision controls">
          <header className="rail-header">
            <p>WHAT THEY SAW</p>
            <h1>Command & visibility</h1>
          </header>

          <label className="control-label" htmlFor="leader">Point of view</label>
          <select
            id="leader"
            value={selectedLeader}
            disabled={!run}
            onChange={(event) => {
              setSelectedLeader(event.target.value);
              if (!event.target.value) setMode('reality');
            }}
          >
            <option value="">Full map · no observer</option>
            {scenario.sides.map((side) => (
              <optgroup key={side.id} label={side.name}>
                {scenario.leaders.filter((leader) => leader.sideId === side.id).map((leader) => (
                  <option key={leader.id} value={leader.id}>{leader.name}</option>
                ))}
              </optgroup>
            ))}
          </select>

          <span className="control-label">Picture</span>
          <div className="segmented" role="group" aria-label="Belief versus reality">
            {(['reality', 'belief', 'split'] as const).map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={mode === item}
                onClick={() => selectMode(item)}
              >
                {item}
              </button>
            ))}
          </div>
          <p className="legend-copy">
            Solid: spotted · dashed: last known · unseen: absent
          </p>

          <button
            className="viewshed-toggle"
            type="button"
            role="switch"
            aria-checked={viewshedEnabled}
            disabled={!selectedLeader}
            onClick={() => setViewshedEnabled((enabled) => !enabled)}
          >
            <span>Viewshed</span>
            <b>{viewshedEnabled ? 'ON' : 'OFF'}</b>
          </button>

          <button
            className="index-heading"
            type="button"
            aria-expanded={indexOpen}
            onClick={() => setIndexOpen((open) => !open)}
          >
            <span>{category.slice(0, -1)} index</span>
            <span>{run && `${entries.length} entries `}{indexOpen ? '−' : '+'}</span>
          </button>
          {indexOpen && (
            <>
              <div className="index-categories" role="group" aria-label="Event categories">
                {categories.map((name) => (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={category === name}
                    onClick={() => setCategory(name)}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <p className="index-explainer">
                {category === 'Decisions' ? (
                  <><b>ORDER</b> reconstructs a historical instruction. <b>EMERGENT</b> is engine-generated.</>
                ) : category === 'Engagements'
                  ? 'Jump to the first simulated contact for each pair. Your point of view stays the same.'
                  : 'Jump to a historical observation. Your point of view stays the same.'}
              </p>
              <ol
                key={category}
                ref={decisionListRef}
                className="decision-list"
                aria-label={category}
                onKeyDown={(event) => {
                  if (event.altKey || event.ctrlKey || event.metaKey) return;
                  const row = (event.target as HTMLElement).closest('li');
                  if (!row) return;
                  let next;
                  switch (event.key) {
                    case 'Home': next = event.currentTarget.firstElementChild; break;
                    case 'End': next = event.currentTarget.lastElementChild; break;
                    case 'ArrowDown': next = row.nextElementSibling; break;
                    case 'ArrowUp': next = row.previousElementSibling; break;
                    default: return;
                  }
                  event.preventDefault();
                  next?.querySelector('button')?.focus();
                }}
              >
                {entries.map((entry) => {
                  const decision = 'kind' in entry ? entry : undefined;
                  const issuer = decision?.issuerLeaderId
                    ? scenario.leaders.find((leader) => leader.id === decision.issuerLeaderId)
                    : undefined;
                  return (
                    <li key={entry.id} className={decision?.kind === 'emergent' ? 'emergent' : ''}>
                      <button
                        type="button"
                        data-decision-id={decision?.id}
                        data-decision-kind={decision?.kind}
                        data-engagement-id={category === 'Engagements' ? entry.id : undefined}
                        data-observation-id={category === 'Observations' ? entry.id : undefined}
                        data-tick={entry.tick}
                        aria-current={selectedEvent === entry.id ? 'true' : undefined}
                        onClick={() => {
                          if (issuer) {
                            setSelectedLeader(issuer.id);
                            setMode('belief');
                            setViewshedEnabled(true);
                          }
                          seek(entry.tick, entry.id);
                        }}
                      >
                        <time>{entry.wallClock}</time>
                        {decision && (
                          <b className={`decision-badge ${decision.kind}`}>
                            {decisionKindLabel(decision.kind)}
                          </b>
                        )}
                        <strong>{entry.label}</strong>
                        {'detail' in entry ? <span>{entry.detail}</span> : (
                          <>
                            {issuer && <span>{issuer.name}</span>}
                            <small>to {entry.recipients.join(', ')}</small>
                          </>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </>
          )}

          <footer className="rail-metrics">
            {runMilliseconds === undefined ? 'Loading terrain and reconstruction…' :
              `Full day ${runMilliseconds.toFixed(0)} ms · viewshed ${viewshedEnabled && viewshedTransition
                ? `${viewshedTransition.current.milliseconds.toFixed(1)} ms`
                : 'off'}`}
            {error && <span className="error">{error}</span>}
          </footer>
        </aside>
      )}

      <section className="timeline" aria-label="Battle timeline">
        <button
          type="button"
          className="play"
          disabled={!run}
          onClick={() => {
            setSelectedEvent('');
            setPlaying((value) => !value);
          }}
        >
          {playing ? 'PAUSE' : 'PLAY'}
        </button>
        <time className="clock">{playbackTime}</time>
        <div className="scrubber-wrap">
          <div className="event-marks" aria-hidden="true">
            {timelineTicks.map(({ id, tick, kind }) => (
              <i key={id} className={kind} style={{ left: `${tick / endTick * 100}%` }} />
            ))}
          </div>
          <input
            aria-label="Simulation time"
            type="range"
            min={0}
            max={endTick}
            step={1}
            value={requestedTick}
            aria-valuetext={formatIndexClock(scenario, requestedTick)}
            disabled={!run}
            onChange={(event) => seek(Number(event.target.value))}
          />
          <div className="timeline-labels"><span>03:00</span><span>12:00</span><span>21:00</span></div>
        </div>
        <div className="speed">
          <label htmlFor="playback-speed">Speed <output>{speed.toFixed(speed < 10 ? 1 : 0)}×</output></label>
          <input
            id="playback-speed"
            aria-label="Playback speed"
            type="range"
            min={0}
            max={1000}
            step={1}
            value={sliderFromSpeed(speed)}
            onChange={(event) => setSpeed(speedFromSlider(Number(event.target.value)))}
          />
          {state?.engagementActive && (
            <small className="speed-cap" role="status">
              contact · {speed > ENGAGEMENT_SPEED_CAP
                ? `capped at ${effectiveSpeed.toFixed(0)}×`
                : `ceiling ${ENGAGEMENT_SPEED_CAP}×`}
            </small>
          )}
        </div>
      </section>
    </main>
  );
}
