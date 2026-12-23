export interface ResilientExecutor {
  execute<T>(fn: () => Promise<T> | T): Promise<T>;
}

/**
 * Method decorator that wraps an async method with a Blossam policy executor.
 */
export function Resilient(executor: ResilientExecutor): MethodDecorator {
  return (_target, _propertyKey, descriptor: PropertyDescriptor) => {
    const original = descriptor.value as (...args: unknown[]) => Promise<unknown>;
    descriptor.value = function (this: unknown, ...args: unknown[]) {
      return executor.execute(() => original.apply(this, args));
    };
    return descriptor;
  };
}
