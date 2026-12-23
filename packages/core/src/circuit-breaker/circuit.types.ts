import type { Clock } from '../contracts/clock.js';

export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export type SlidingWindowConfig =
  | { readonly type: 'count'; readonly size: number }
  | { readonly type: 'time'; readonly duration: number };

export interface CircuitStateMachineOptions {
  readonly name: string;
  readonly failureThreshold?: number;
  readonly resetTimeout: number;
  readonly halfOpenMaxCalls: number;
  readonly clock?: Clock;
  readonly onTransition?: (from: CircuitState, to: CircuitState) => void;
}
