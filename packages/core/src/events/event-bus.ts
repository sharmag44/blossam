/**
 * Supported lifecycle event names emitted by Blossam policies.
 */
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

/**
 * Structured payload delivered to event listeners.
 */
export interface BlossamEventPayload {
  /** Name of the policy that emitted the event. */
  readonly policy: string;
  /** Unix timestamp (ms) when the event occurred. */
  readonly timestamp: number;
  /** Execution duration in milliseconds, when applicable. */
  readonly durationMs?: number | undefined;
  /** Retry attempt number, when applicable. */
  readonly attempt?: number | undefined;
  /** Stable error code, when applicable. */
  readonly errorCode?: string | undefined;
  /** Additional non-sensitive metadata. */
  readonly metadata?: Record<string, unknown> | undefined;
}

/** Callback invoked when a matching event is emitted. */
export type BlossamEventListener = (payload: BlossamEventPayload) => void;

/**
 * Lightweight typed publish/subscribe event bus for Blossam lifecycle events.
 */
export class BlossamEventBus {
  private readonly listeners = new Map<BlossamEventName, Set<BlossamEventListener>>();

  /**
   * Subscribes a listener to the specified event.
   *
   * @param event - Event name to listen for.
   * @param listener - Callback invoked on each emission.
   * @returns An unsubscribe function that removes this listener.
   */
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

  /**
   * Synchronously delivers `payload` to all listeners registered for `event`.
   *
   * @param event - Event name to emit.
   * @param payload - Structured event payload.
   */
  public emit(event: BlossamEventName, payload: BlossamEventPayload): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const listener of set) {
      listener(payload);
    }
  }

  /**
   * Removes all listeners for a specific event, or all events when omitted.
   *
   * @param event - Optional event name to clear.
   */
  public removeAllListeners(event?: BlossamEventName): void {
    if (event) {
      this.listeners.delete(event);
    } else {
      this.listeners.clear();
    }
  }
}
