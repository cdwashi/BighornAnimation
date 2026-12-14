import type { Scenario } from '../../src/schema/scenario-schema';
import { minuteToTick, tickToWallClock } from '../../engine/src/clock';
import type { SimEvent } from '../../engine/src/events';

interface IndexEntry {
  id: string;
  tick: number;
  wallClock: string;
  label: string;
}

export interface EventEntry extends IndexEntry {
  detail: string;
}

export interface DecisionEntry extends IndexEntry {
  issuerLeaderId?: string;
  recipients: string[];
  kind: 'order' | 'emergent';
  orderId?: string;
}

export function formatIndexClock(scenario: Scenario, tick: number): string {
  const { start, tickSeconds } = scenario.clock;
  const clock = tickToWallClock(start, tick, tickSeconds);
  const seconds = (tick * tickSeconds) % 60;
  return seconds ? `${clock}:${String(seconds).padStart(2, '0')}` : clock;
}

function compareEvents(left: SimEvent, right: SimEvent): number {
  return left.tick - right.tick || left.sequence - right.sequence;
}

export function decisionKindLabel(kind: DecisionEntry['kind']): 'ORDER' | 'EMERGENT' {
  return kind === 'order' ? 'ORDER' : 'EMERGENT';
}

function orderLabel(order: Scenario['orders'][number]): string {
  if (order.id === 'martini-msg') return 'Cooke note: come on — be quick — bring packs';
  if (order.historicalText && !order.historicalText.startsWith('BASELINE')) {
    return order.historicalText.length > 66
      ? `${order.historicalText.slice(0, 63)}…`
      : order.historicalText;
  }
  return `${order.type.replaceAll('_', ' ').toLowerCase()} · ${order.id.replaceAll('-', ' ')}`;
}

export function buildDecisionIndex(
  scenario: Scenario,
  events: readonly SimEvent[],
): DecisionEntry[] {
  const orders = scenario.orders.map((order): DecisionEntry => {
    const tick = minuteToTick(order.issuedAtMinute, scenario.clock.tickSeconds);
    return {
      id: `order:${order.id}`,
      orderId: order.id,
      tick,
      wallClock: formatIndexClock(scenario, tick),
      issuerLeaderId: order.issuerLeaderId,
      label: orderLabel(order),
      recipients: [...order.recipientUnitIds],
      kind: 'order',
    };
  });
  const emergent = events
    .filter((event) => event.type === 'camp-defense-activated' ||
      (event.type === 'leader-killed' && event.leaderId))
    .sort(compareEvents)
    .map((event): DecisionEntry => {
      const death = event.type === 'leader-killed';
      const leader = death
        ? scenario.leaders.find((candidate) => candidate.id === event.leaderId)
        : scenario.leaders.find((candidate) => candidate.attachedToUnitId === event.unitId);
      return {
        id: `${death ? 'leader-death' : 'camp'}:${event.sequence}`,
        tick: event.tick,
        wallClock: formatIndexClock(scenario, event.tick),
        issuerLeaderId: leader?.id,
        label: death
          ? `Leader killed · ${leader?.name ?? event.leaderId}`
          : `Camp defense activates · ${event.unitId}`,
        recipients: [event.unitId],
        kind: 'emergent',
      };
    });
  // Stable sort keeps scenario order first, then simulation sequence within a tick.
  return [...orders, ...emergent].sort((left, right) => left.tick - right.tick);
}

function unitName(scenario: Scenario, id: string): string {
  return scenario.units.find((unit) => unit.id === id)?.name ?? id;
}

export function buildEngagementIndex(
  scenario: Scenario,
  events: readonly SimEvent[],
): EventEntry[] {
  const seen = new Set<string>();
  const entries: EventEntry[] = [];
  const states = events.filter((event) => event.type === 'engagement-state').sort(compareEvents);
  for (const { engagementId, tick, unitId, targetUnitId, engagementState } of states) {
    if (!engagementId || seen.has(engagementId)) continue;
    seen.add(engagementId);
    const unit = unitName(scenario, unitId);
    entries.push({
      // Engine pair IDs contain a NUL separator. Keep it out of DOM attributes.
      id: `engagement:${encodeURIComponent(engagementId)}`,
      tick,
      wallClock: formatIndexClock(scenario, tick),
      label: targetUnitId ? `${unit} vs. ${unitName(scenario, targetUnitId)}` : unit,
      detail: engagementState ? `First state · ${engagementState}` : 'First engagement state',
    });
  }
  return entries;
}

// PRD section 11 places both off-map Crow’s Nest observations on the accuracy report only.
const reportOnly = new Set(['obs-scouts-pony-herd', 'obs-custer-crows-nest-haze']);

export function buildObservationIndex(scenario: Scenario): EventEntry[] {
  return scenario.observationEvents
    .filter((event) => !reportOnly.has(event.id))
    .sort((left, right) => left.minute - right.minute)
    .map((event) => {
      const tick = minuteToTick(event.minute, scenario.clock.tickSeconds);
      const { observerLeaderId, observerUnitId } = event;
      const observer = observerLeaderId
        ? scenario.leaders.find((leader) => leader.id === observerLeaderId)?.name ?? observerLeaderId
        : observerUnitId && unitName(scenario, observerUnitId);
      return {
        id: `observation:${event.id}`,
        tick,
        wallClock: formatIndexClock(scenario, tick),
        label: event.target.description,
        detail: `Historical · ${event.observed ? 'seen' : 'not seen'}${observer ? ` · ${observer}` : ''}`,
      };
    });
}
