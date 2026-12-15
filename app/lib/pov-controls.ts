import type { LeaderRuntime, UnitRuntime } from '../../engine/src/state';
import type { Leader } from '../../src/schema/scenario-schema';
import type { DisplayMarkerProjection, ScreenPoint } from './map-interactions';

export function viewshedPresetEnabled(parameters: URLSearchParams): boolean {
  const mode = parameters.get('mode');
  return mode === 'belief' || mode === 'split' ||
    parameters.get('index') === 'cooke' ||
    parameters.get('scene') === 'reno-1620';
}

interface ObserverMarker {
  unit: Pick<UnitRuntime, 'id' | 'endState' | 'withdrawnOffField'>;
  ghosted: boolean;
}

/** Use the viewshed attachment, but only at its displayed position in this pane. */
export function observerHaloPoint(
  leader: Pick<Leader, 'id' | 'attachedToUnitId'> | undefined,
  leaders: readonly LeaderRuntime[] | undefined,
  markers: ReadonlyMap<string, ObserverMarker>,
  layout: readonly DisplayMarkerProjection[],
): ScreenPoint | undefined {
  if (!leader || !leaders?.find((item) => item.id === leader.id)?.alive) return;
  const marker = markers.get(leader.attachedToUnitId);
  if (!marker || marker.ghosted || marker.unit.endState || marker.unit.withdrawnOffField) return;
  return layout.find((placement) => placement.id === marker.unit.id)?.displayPoint;
}
