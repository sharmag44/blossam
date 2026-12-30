/** Predicate function used to classify whether a policy should handle an error. */
export type ErrorMatcher = (error: unknown) => boolean;

/** Constructor type accepted by {@link handleType}. */
export type ErrorConstructor<T extends Error = Error> = abstract new (...args: never[]) => T;

/**
 * Matches any thrown error.
 *
 * @returns A matcher that always returns `true`.
 */
export function handleAll(): ErrorMatcher {
  return () => true;
}

/**
 * Matches errors that are instances of the given constructor.
 *
 * @param ctor - Error class constructor to check with `instanceof`.
 * @returns A matcher returning `true` for matching instances.
 */
export function handleType<T extends Error>(ctor: ErrorConstructor<T>): ErrorMatcher {
  return (error: unknown) => error instanceof ctor;
}

/**
 * Matches errors satisfying a custom predicate.
 *
 * @param predicate - Function inspecting the thrown error.
 * @returns The provided predicate as an {@link ErrorMatcher}.
 */
export function handleWhen(predicate: (error: unknown) => boolean): ErrorMatcher {
  return predicate;
}
