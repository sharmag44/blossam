import { systemClock, type Clock } from '../contracts/clock.js';
import { CircuitOpenError, HalfOpenLimitError } from '../errors/blossam-error.js';
import type { CircuitState, CircuitStateMachineOptions } from './circuit.types.js';

export class CircuitStateMachine {
  private readonly name: string;
  private readonly failureThreshold: number;
  private readonly resetTimeout: number;
  private readonly halfOpenMaxCalls: number;
  private readonly clock: Clock;
  private readonly onTransition: ((from: CircuitState, to: CircuitState) => void) | undefined;

  private state: CircuitState = 'CLOSED';
  private consecutiveFailures = 0;
  private openedAt: number | undefined;
  private halfOpenCalls = 0;
  private generation = 0;

  constructor(options: CircuitStateMachineOptions) {
    this.name = options.name;
    this.failureThreshold = options.failureThreshold ?? 5;
    this.resetTimeout = options.resetTimeout;
    this.halfOpenMaxCalls = options.halfOpenMaxCalls;
    this.clock = options.clock ?? systemClock;
    this.onTransition = options.onTransition;
  }

  public getState(): CircuitState {
    if (this.state === 'OPEN' && this.openedAt !== undefined) {
      if (this.clock.now() - this.openedAt >= this.resetTimeout) {
        this.transition('HALF_OPEN');
      }
    }
    return this.state;
  }

  public acquirePermission(): number | undefined {
    const current = this.getState();
    if (current === 'OPEN') {
      throw new CircuitOpenError(this.name, { openedAt: this.openedAt });
    }
    if (current === 'HALF_OPEN') {
      if (this.halfOpenCalls >= this.halfOpenMaxCalls) {
        throw new HalfOpenLimitError(this.name, { halfOpenMaxCalls: this.halfOpenMaxCalls });
      }
      this.halfOpenCalls += 1;
      return this.generation;
    }
  }

  public releasePermission(generation: number | undefined): void {
    if (generation !== undefined && this.state === 'HALF_OPEN' && this.generation === generation) {
      this.halfOpenCalls = Math.max(0, this.halfOpenCalls - 1);
    }
  }

  public onSuccess(): void {
    if (this.state === 'HALF_OPEN') {
      this.reset();
      return;
    }
    this.consecutiveFailures = 0;
  }

  public onFailure(): void {
    if (this.state === 'HALF_OPEN') {
      this.open();
      return;
    }
    this.consecutiveFailures += 1;
    if (this.consecutiveFailures >= this.failureThreshold) {
      this.open();
    }
  }

  public open(): void {
    this.openedAt = this.clock.now();
    this.halfOpenCalls = 0;
    this.transition('OPEN');
  }

  public close(): void {
    this.reset();
  }

  public reset(): void {
    this.consecutiveFailures = 0;
    this.openedAt = undefined;
    this.halfOpenCalls = 0;
    this.transition('CLOSED');
  }

  private transition(next: CircuitState): void {
    if (this.state === next) return;
    this.generation += 1;
    const prev = this.state;
    this.state = next;
    this.onTransition?.(prev, next);
  }
}
