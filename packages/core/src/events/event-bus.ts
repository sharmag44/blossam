export type BlossamEventName =
  | 'circuit.open'
  | 'circuit.close'
  | 'circuit.halfOpen'
  | 'execution.success'
  | 'execution.failure'
  | 'execution.rejected'
  | 'retry.attempt'
  | 'timeout.exceeded'
  | 'fallback.executed'
  | 'bulkhead.rejected';

export interface BlossamEventPayload {
  readonly policy: string;
  readonly timestamp: number;
  readonly durationMs?: number | undefined;
  readonly attempt?: number | undefined;
  readonly errorCode?: string | undefined;
  readonly metadata?: Record<string, unknown> | undefined;
}

export type BlossamEventListener = (payload: BlossamEventPayload) => void;

export class BlossamEventBus {
  private readonly listeners = new Map<BlossamEventName, Set<BlossamEventListener>>();

  public on(event: BlossamEventName, listener: BlossamEventListener): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener);
    return () => {
      set?.delete(listener);
    };
  }

  public emit(event: BlossamEventName, payload: BlossamEventPayload): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const listener of set) {
      listener(payload);
    }
  }

  public removeAllListeners(event?: BlossamEventName): void {
    if (event) {
      this.listeners.delete(event);
    } else {
      this.listeners.clear();
    }
  }
}
