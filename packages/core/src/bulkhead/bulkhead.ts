import { BulkheadRejectedError, QueueTimeoutError } from '../errors/blossam-error.js';

export interface BulkheadOptions {
  readonly name?: string;
  readonly maxConcurrent: number;
  readonly maxQueueSize?: number;
  readonly queueTimeout?: number;
}

interface QueueEntry {
  readonly resolve: () => void;
  readonly timer: ReturnType<typeof setTimeout> | undefined;
}

export class Bulkhead {
  public readonly name: string;
  private readonly maxConcurrent: number;
  private readonly maxQueueSize: number;
  private readonly queueTimeout: number | undefined;
  private active = 0;
  private readonly queue: QueueEntry[] = [];

  constructor(options: BulkheadOptions) {
    this.name = options.name ?? 'bulkhead';
    this.maxConcurrent = options.maxConcurrent;
    this.maxQueueSize = options.maxQueueSize ?? 0;
    this.queueTimeout = options.queueTimeout;
  }

  public async execute<T>(fn: () => Promise<T> | T): Promise<T> {
    await this.acquire();
    try {
      return await fn();
    } finally {
      this.release();
    }
  }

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

  private release(): void {
    this.active -= 1;
    const next = this.queue.shift();
    if (next) {
      if (next.timer !== undefined) clearTimeout(next.timer);
      next.resolve();
    }
  }
}
