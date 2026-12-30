/**
 * Structural interface for any policy exposing an `execute` method.
 */
export interface ExecutablePolicy {
  execute<T>(fn: () => Promise<T> | T): Promise<T>;
}

/**
 * Composes multiple resilience policies from outermost to innermost.
 *
 * @param policies - Ordered list of policies to apply (first wraps second, etc.).
 * @returns A single {@link ExecutablePolicy} executing the composed chain.
 */
export function wrap(...policies: ExecutablePolicy[]): ExecutablePolicy {
  return {
    execute<T>(fn: () => Promise<T> | T): Promise<T> {
      let current: () => Promise<T> | T = fn;
      for (let i = policies.length - 1; i >= 0; i--) {
        const policy = policies[i]!;
        const next = current;
        current = () => policy.execute(next);
      }
      return Promise.resolve(current());
    },
  };
}
