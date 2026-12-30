# @blossam/opentelemetry

OpenTelemetry tracing helper for [Blossam](https://www.npmjs.com/package/blossam).

Requires **Node.js 22+**.

## Install

```sh
npm install @blossam/opentelemetry blossam @opentelemetry/api
```

## Real-Time Usage

Wrap your Blossam execution with `traceExecution(tracer, policyName, fn)` to record span attributes (`blossam.policy`, `blossam.outcome`) and exceptions automatically:

```ts
import { trace } from '@opentelemetry/api';
import { Blossam } from 'blossam';
import { traceExecution } from '@blossam/opentelemetry';

const tracer = trace.getTracer('my-service');

const paymentApi = Blossam.create({
  name: 'payment-api',
  circuitBreaker: true,
  retry: 3,
  timeout: 3000,
});

export async function getPaymentStatus(orderId: string) {
  return traceExecution(tracer, 'payment-api', () =>
    paymentApi.fetch(`https://api.example.com/payments/${orderId}`).then((r) => r.json())
  );
}
```

## TypeScript Exports

- `traceExecution(tracer, policyName, fn)`
- `TracerLike`
- `SpanLike`

See the [core Blossam README](https://github.com/sharmag44/blossam#readme) for full policy options.

## License

MIT
