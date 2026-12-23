import { describe, expect, it } from 'vitest';
import { blossamFastifyPlugin } from '../src/index.js';

describe('@blossam/fastify', () => {
  it('decorates the Fastify instance with the Blossam executor', async () => {
    const decorations = new Map<string, unknown>();
    const executor = { execute: <T>(fn: () => Promise<T> | T) => Promise.resolve(fn()) };

    await blossamFastifyPlugin(
      { decorate: (name, value) => decorations.set(name, value) },
      { executor }
    );

    expect(decorations.get('blossam')).toBe(executor);
  });
});
