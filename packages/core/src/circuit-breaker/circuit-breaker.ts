import { OperationAbortedError } from '../errors/blossam-error.js';
import { systemClock, type Clock } from '../contracts/clock.js';
import type { CircuitState, SlidingWindowConfig } from './circuit.types.js';
import { SlidingWindow } from './sliding-window.js';
import { CircuitStateMachine } from './state-machine.js';

export interface CircuitBreakerOptions {
  readonly name: string;
  readonly failureThreshold?: number;
  readonly failureRateThreshold?: number;
  readonly slowCallRateThreshold?: number;
  readonly slowCallDurationThreshold?: number;
  readonly minimumCalls?: number;
  readonly slidingWindow?: SlidingWindowConfig;
  readonly resetTimeout?: number;
  readonly halfOpenMaxCalls?: number;
  readonly clock?: Clock;
  readonly isFailure?: (error: unknown) => boolean;
  readonly onTransition?: (from: CircuitState, to: CircuitState) => void;
}

export class CircuitBreaker {
  public readonly name: string;
  private readonly clock: Clock;
  private readonly stateMachine: CircuitStateMachine;
  private readonly window: SlidingWindow | undefined;
  private readonly failureRateThreshold: number | undefined;
  private readonly slowCallRateThreshold: number | undefined;
  private readonly slowCallDurationThreshold: number | undefined;
  private readonly minimumCalls: number;
  private readonly isFailure: (error: unknown) => boolean;

  constructor(options: CircuitBreakerOptions) {
    this.name = options.name;
    this.clock = options.clock ?? systemClock;
    this.failureRateThreshold = options.failureRateThreshold;
    this.slowCallRateThreshold = options.slowCallRateThreshold;
    this.slowCallDurationThreshold = options.slowCallDurationThreshold;
    this.minimumCalls = options.minimumCalls ?? 10;
    this.isFailure = options.isFailure ?? (() => true);

    if (options.slidingWindow) {
      this.window = new SlidingWindow(options.slidingWindow, this.clock);
    }

    this.stateMachine = new CircuitStateMachine({
      name: options.name,
      failureThreshold: options.failureThreshold ?? 5,
      resetTimeout: options.resetTimeout ?? 30_000,
      halfOpenMaxCalls: options.halfOpenMaxCalls ?? 3,
      clock: this.clock,
      onTransition: (from, to) => {
        if (to === 'CLOSED') {
          this.window?.reset();
        }
        options.onTransition?.(from, to);
      },
    });
  }

  public getState(): CircuitState {
    return this.stateMachine.getState();
  }

  public async execute<T>(fn: () => Promise<T> | T, signal?: AbortSignal): Promise<T> {
    if (signal?.aborted) throw new OperationAbortedError(this.name, signal.reason);
    const permission = this.stateMachine.acquirePermission();
    const start = this.clock.now();

    try {
      const result = await fn();
      const duration = this.clock.now() - start;
      const slow =
        this.slowCallDurationThreshold !== undefined &&
        duration >= this.slowCallDurationThreshold;

      this.recordOutcome(false, slow);
      return result;
    } catch (error) {
      if (signal?.aborted) {
        this.stateMachine.releasePermission(permission);
        throw new OperationAbortedError(this.name, signal.reason);
      }
      const duration = this.clock.now() - start;
      const slow =
        this.slowCallDurationThreshold !== undefined &&
        duration >= this.slowCallDurationThreshold;

      if (this.isFailure(error)) {
        this.recordOutcome(true, slow);
      } else {
        this.recordOutcome(false, slow);
      }
      throw error;
    }
  }

  public open(): void {
    this.stateMachine.open();
  }

  public close(): void {
    this.stateMachine.close();
  }

  public reset(): void {
    this.window?.reset();
    this.stateMachine.reset();
  }

  private recordOutcome(failed: boolean, slow: boolean): void {
    if (this.window) {
      const metrics = this.window.record(failed, slow);
      if (this.stateMachine.getState() === 'HALF_OPEN') {
        if (failed) {
          this.stateMachine.onFailure();
        } else {
          this.stateMachine.onSuccess();
        }
        return;
      }

      if (metrics.totalCalls >= this.minimumCalls) {
        const failureTripped =
          this.failureRateThreshold !== undefined &&
          metrics.failureRate >= this.failureRateThreshold;
        const slowTripped =
          this.slowCallRateThreshold !== undefined &&
          metrics.slowCallRate >= this.slowCallRateThreshold;

        if (failureTripped || slowTripped) {
          this.stateMachine.open();
          return;
        }
      }
      return;
    }

    if (failed) {
      this.stateMachine.onFailure();
    } else {
      this.stateMachine.onSuccess();
    }
  }
}
