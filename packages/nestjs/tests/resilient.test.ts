import { describe, expect, it } from 'vitest';
import { Resilient } from '../src/index.js';

describe('@blossam/nestjs', () => {
  it('wraps a method descriptor with the provided executor', async () => {
    let wrapped = 0;
    const executor = {
      execute<T>(fn: () => Promise<T> | T) {
        wrapped += 1;
        return Promise.resolve(fn());
      },
    };

    const target = {};
    const descriptor: PropertyDescriptor = {
      value: async () => 'ok',
    };

    Resilient(executor)(target, 'charge', descriptor);

    expect(await descriptor.value()).toBe('ok');
    expect(wrapped).toBe(1);
  });
});
