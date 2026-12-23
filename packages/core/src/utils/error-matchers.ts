export type ErrorMatcher = (error: unknown) => boolean;

export type ErrorConstructor<T extends Error = Error> = abstract new (...args: never[]) => T;

/**
 * Matches any error.
 */
export function handleAll(): ErrorMatcher {
  return () => true;
}

/**
 * Matches errors that are instances of the given constructor.
 */
export function handleType<T extends Error>(ctor: ErrorConstructor<T>): ErrorMatcher {
  return (error: unknown) => error instanceof ctor;
}

/**
 * Matches errors satisfying a custom predicate.
 */
export function handleWhen(predicate: (error: unknown) => boolean): ErrorMatcher {
  return predicate;
}
