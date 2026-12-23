import { describe, expect, it } from 'vitest';
import { traceExecution, type TracerLike } from '../src/index.js';

describe('@blossam/opentelemetry', () => {
  it('records span attributes and ends the span', async () => {
    const attrs: Record<string, string | number | boolean> = {};
    let ended = false;

    const tracer: TracerLike = {
      async startActiveSpan(_name, fn) {
        return fn({
          setAttribute: (k, v) => {
            attrs[k] = v;
          },
          end: () => {
            ended = true;
          },
        });
      },
    };

    const result = await traceExecution(tracer, 'payment', async () => 'done');
    expect(result).toBe('done');
    expect(attrs['blossam.policy']).toBe('payment');
    expect(attrs['blossam.outcome']).toBe('success');
    expect(ended).toBe(true);
  });
});
