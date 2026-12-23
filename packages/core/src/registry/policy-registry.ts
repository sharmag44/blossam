export class PolicyRegistry<T = unknown> {
  private readonly policies = new Map<string, T>();

  public register(name: string, policy: T): void {
    this.policies.set(name, policy);
  }

  public get(name: string): T | undefined {
    return this.policies.get(name);
  }

  public has(name: string): boolean {
    return this.policies.has(name);
  }

  public delete(name: string): boolean {
    return this.policies.delete(name);
  }

  public list(): string[] {
    return Array.from(this.policies.keys());
  }

  public clear(): void {
    this.policies.clear();
  }
}
