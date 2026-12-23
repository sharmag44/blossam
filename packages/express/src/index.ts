export interface ExpressExecutor {
  execute<T>(fn: () => Promise<T> | T): Promise<T>;
}

export type ExpressNextFunction = (err?: unknown) => void;

export function createBlossamMiddleware(executor: ExpressExecutor) {
  return async (
    _req: unknown,
    _res: unknown,
    next: ExpressNextFunction
  ): Promise<void> => {
    try {
      await executor.execute(() => Promise.resolve());
      next();
    } catch (error) {
      next(error);
    }
  };
}
