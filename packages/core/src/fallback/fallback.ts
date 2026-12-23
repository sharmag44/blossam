import { FallbackError } from '../errors/blossam-error.js';

export interface FallbackOptions<T> {
  readonly name?: string;
  readonly handler: (error: unknown) => Promise<T> | T;
  readonly shouldFallback?: (error: unknown) => boolean;
}

export class Fallback<T> {
  public readonly name: string;
  private readonly handler: (error: unknown) => Promise<T> | T;
  private readonly shouldFallback: (error: unknown) => boolean;

  constructor(options: FallbackOptions<T>) {
    this.name = options.name ?? 'fallback';
    this.handler = options.handler;
    this.shouldFallback = options.shouldFallback ?? (() => true);
  }

  public async execute(fn: () => Promise<T> | T): Promise<T> {
    try {
      return await fn();
    } catch (error) {
      if (!this.shouldFallback(error)) {
        throw error;
      }

      try {
        return await this.handler(error);
      } catch (fallbackError) {
        throw new FallbackError('Fallback handler failed', this.name, fallbackError);
      }
    }
  }
}
