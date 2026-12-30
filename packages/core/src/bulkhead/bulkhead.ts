import { BulkheadRejectedError, QueueTimeoutError } from '../errors/blossam-error.js';

/**
 * Configuration options for {@link Bulkhead}.
 */
export interface BulkheadOptions {
  /** Logical name identifying this bulkhead. */
  readonly name?: string;
  /** Maximum number of operations allowed to run concurrently. */
  readonly maxConcurrent: number;
  /** Maximum number of callers allowed to wait in the queue when at capacity. */
  readonly maxQueueSize?: number;
  /** Maximum time (ms) a caller may wait in the queue before failing with {@link QueueTimeoutError}. */
  readonly queueTimeout?: number;
}

interface QueueEntry {
  readonly resolve: () => void;
  readonly timer: ReturnType<typeof setTimeout> | undefined;
}

/**
 * Concurrency isolation policy that bounds simultaneous executions and queued
 * callers per dependency so one slow service cannot exhaust shared resources.
 */
export class Bulkhead {
  /** Logical name of this bulkhead. */
  public readonly name: string;
  private readonly maxConcurrent: number;
  private readonly maxQueueSize: number;
  private readonly queueTimeout: number | undefined;
  private active = 0;
  private readonly queue: QueueEntry[] = [];

  /**
   * Creates a new {@link Bulkhead} instance.
   *
   * @param options - Concurrency and queue configuration.
   */
  constructor(options: BulkheadOptions) {
    this.name = options.name ?? 'bulkhead';
    this.maxConcurrent = options.maxConcurrent;
    this.maxQueueSize = options.maxQueueSize ?? 0;
    this.queueTimeout = options.queueTimeout;
  }

  /**
   * Executes an operation within the bulkhead's concurrency limit.
   *
   * @param fn - Async or sync operation to run once a slot is acquired.
   * @returns The resolved result of `fn`.
   */
  public async execute<T>(fn: () => Promise<T> | T): Promise<T> {
    await this.acquire();
    try {
      return await fn();
    } finally {
      this.release();
    }
  }

  /**
   * Acquires an execution slot immediately, queues the caller if space remains,
   * or rejects with {@link BulkheadRejectedError} when full.
   */
  private acquire(): Promise<void> {
    if (this.active < this.maxConcurrent) {
      this.active += 1;
      return Promise.resolve();
    }

    if (this.queue.length >= this.maxQueueSize) {
      return Promise.reject(
        new BulkheadRejectedError(this.name, {
          active: this.active,
          queued: this.queue.length,
        })
      );
    }

    return new Promise<void>((resolve, reject) => {
      const entry: QueueEntry = {
        resolve: () => {
          this.active += 1;
          resolve();
        },
        timer:
          this.queueTimeout !== undefined
            ? setTimeout(() => {
                const idx = this.queue.indexOf(entry);
                if (idx !== -1) this.queue.splice(idx, 1);
                reject(new QueueTimeoutError(this.queueTimeout!, this.name));
              }, this.queueTimeout)
            : undefined,
      };
      this.queue.push(entry);
    });
  }

  /**
   * Releases an active execution slot and wakes the next queued caller, if any.
   */
  private release(): void {
    this.active -= 1;
    const next = this.queue.shift();
    if (next) {
      if (next.timer !== undefined) clearTimeout(next.timer);
      next.resolve();
    }
  }
}
