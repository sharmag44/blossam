/**
 * Deduplicates concurrent in-flight async calls sharing the same key.
 * Useful for preventing cache stampedes when multiple callers request the same resource simultaneously.
 */
export class Coalescer {
  private readonly inflight = new Map<string, Promise<unknown>>();

  /**
   * Executes `fn` for `key`, or returns the existing in-flight promise if one is already running.
   *
   * @param key - Deduplication key identifying the resource.
   * @param fn - Async operation to execute when no matching call is in flight.
   * @returns Shared promise resolving or rejecting with the result of `fn`.
   */
  public async execute<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const existing = this.inflight.get(key) as Promise<T> | undefined;
    if (existing) {
      return existing;
    }

    const promise = fn().finally(() => {
      this.inflight.delete(key);
    });

    this.inflight.set(key, promise);
    return promise;
  }

  /**
   * Returns the current number of distinct in-flight keys.
   */
  public get size(): number {
    return this.inflight.size;
  }
}
