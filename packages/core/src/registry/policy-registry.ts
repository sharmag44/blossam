/**
 * Simple in-memory registry for storing and reusing named resilience policies.
 */
export class PolicyRegistry<T = unknown> {
  private readonly policies = new Map<string, T>();

  /** Registers (or replaces) a policy under the given name. */
  public register(name: string, policy: T): void {
    this.policies.set(name, policy);
  }

  /** Retrieves a registered policy by name, or `undefined` if not found. */
  public get(name: string): T | undefined {
    return this.policies.get(name);
  }

  /** Checks whether a policy with the given name is registered. */
  public has(name: string): boolean {
    return this.policies.has(name);
  }

  /** Removes a registered policy by name. Returns `true` if it existed. */
  public delete(name: string): boolean {
    return this.policies.delete(name);
  }

  /** Returns an array of all registered policy names. */
  public list(): string[] {
    return Array.from(this.policies.keys());
  }

  /** Removes all registered policies from the registry. */
  public clear(): void {
    this.policies.clear();
  }
}
