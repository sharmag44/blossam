import { TimeoutError } from '../errors/blossam-error.js';

export interface TimeoutOptions {
  readonly name?: string;
  readonly duration: number;
}

export class Timeout {
  public readonly name: string;
  public readonly duration: number;

  constructor(options: TimeoutOptions) {
    this.name = options.name ?? 'timeout';
    this.duration = options.duration;
  }

  public async execute<T>(fn: (signal: AbortSignal) => Promise<T> | T): Promise<T> {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        const error = new TimeoutError(this.duration, this.name);
        controller.abort(error);
        reject(error);
      }, this.duration);
    });

    try {
      return await Promise.race([Promise.resolve(fn(controller.signal)), timeoutPromise]);
    } finally {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    }
  }
}
