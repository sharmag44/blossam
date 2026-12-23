export class Coalescer {
  private readonly inflight = new Map<string, Promise<unknown>>();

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

  public get size(): number {
    return this.inflight.size;
  }
}
