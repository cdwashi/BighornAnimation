import type { WorkerRequest, WorkerResponse } from './sim-messages';
import type { SimulationSelection } from './variants-panel';

export type PlaybackRun = Extract<WorkerResponse, { type: 'ready' }>;
export type PlaybackMoveRequest = Extract<WorkerRequest, { type: 'advance' | 'seek' }>;

/** Synchronous gate for worker messages, including the gap before React renders a rerun. */
export class PlaybackSession {
  private runId = 0;
  private requestId = 0;
  private pendingMove?: { requestId: number; tick: number };
  private retainedTick = 0;
  current?: PlaybackRun;

  begin(selection: SimulationSelection, tick = this.retainedTick) {
    this.current = undefined;
    this.pendingMove = undefined;
    this.retainedTick = tick;
    return {
      type: 'init', runId: ++this.runId, tick, ...selection,
    } satisfies WorkerRequest;
  }

  move(type: 'advance' | 'seek', tick: number): PlaybackMoveRequest | undefined {
    if (!this.current || (type === 'advance' && this.pendingMove !== undefined)) return;
    // A deliberate jump supersedes an in-flight advance and survives another init.
    if (type === 'seek') this.retainedTick = tick;
    const requestId = ++this.requestId;
    this.pendingMove = { requestId, tick };
    return { type, tick, runId: this.runId, requestId };
  }

  accept(message: WorkerResponse): boolean {
    if (message.runId !== this.runId) return false;
    switch (message.type) {
      case 'ready':
        if (this.current || message.state.tick !== this.retainedTick) return false;
        this.current = message;
        return true;
      case 'state':
        if (
          !this.current ||
          !this.pendingMove ||
          message.requestId !== this.pendingMove.requestId ||
          message.state.tick !== this.pendingMove.tick
        ) return false;
        this.current = { ...this.current, state: message.state };
        this.retainedTick = message.state.tick;
        this.pendingMove = undefined;
        return true;
      case 'viewshed':
        return message.tick === this.current?.state.tick && message.tick === this.retainedTick;
      case 'error':
        if (message.requestId === undefined) return true;
        if (!this.pendingMove || message.requestId !== this.pendingMove.requestId) return false;
        this.pendingMove = undefined;
        if (this.current) this.retainedTick = this.current.state.tick;
        return true;
    }
  }
}
