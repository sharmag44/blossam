export type DistributedCircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface RedisClientLike {
  get(key: string): Promise<string | null>;
  set(
    key: string,
    value: string,
    options?: { PX?: number; NX?: boolean }
  ): Promise<string | null>;
  del(key: string): Promise<number>;
}

export interface RedisStateStoreOptions {
  readonly client: RedisClientLike;
  readonly prefix?: string;
  readonly defaultTtlMs?: number;
}

export class RedisStateStore {
  private readonly client: RedisClientLike;
  private readonly prefix: string;
  private readonly defaultTtlMs: number;

  constructor(options: RedisStateStoreOptions) {
    this.client = options.client;
    this.prefix = options.prefix ?? 'blossam:';
    this.defaultTtlMs = options.defaultTtlMs ?? 60_000;
  }

  public async getState(name: string): Promise<DistributedCircuitState | null> {
    const raw = await this.client.get(this.stateKey(name));
    if (raw === 'CLOSED' || raw === 'OPEN' || raw === 'HALF_OPEN') {
      return raw;
    }
    return null;
  }

  public async setState(
    name: string,
    state: DistributedCircuitState,
    ttlMs = this.defaultTtlMs
  ): Promise<void> {
    await this.client.set(this.stateKey(name), state, { PX: ttlMs });
  }

  /**
   * Attempts to acquire an exclusive distributed half-open probe lease.
   * Uses atomic SET NX PX semantics so only one instance probes at a time.
   */
  public async acquireProbeLease(
    name: string,
    ownerId: string,
    leaseTtlMs = 5_000
  ): Promise<boolean> {
    const result = await this.client.set(this.probeKey(name), ownerId, {
      NX: true,
      PX: leaseTtlMs,
    });
    return result !== null;
  }

  public async releaseProbeLease(name: string, ownerId: string): Promise<boolean> {
    const current = await this.client.get(this.probeKey(name));
    if (current !== ownerId) {
      return false;
    }
    await this.client.del(this.probeKey(name));
    return true;
  }

  public async reset(name: string): Promise<void> {
    await this.client.del(this.stateKey(name));
    await this.client.del(this.probeKey(name));
  }

  private stateKey(name: string): string {
    return `${this.prefix}circuit:${name}:state`;
  }

  private probeKey(name: string): string {
    return `${this.prefix}circuit:${name}:probe`;
  }
}
