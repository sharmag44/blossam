# @blossam/prometheus

Prometheus text exposition metrics formatter for [Blossam](https://www.npmjs.com/package/blossam).

Requires **Node.js 22+**.

## Install

```sh
npm install @blossam/prometheus blossam
```

## Real-Time Usage

Pair `MetricsCollector` from `blossam` with `formatPrometheusMetrics` and expose a `/metrics` endpoint:

```js
import express from 'express';
import { Blossam, CircuitOpenError, MetricsCollector } from 'blossam';
import { formatPrometheusMetrics } from '@blossam/prometheus';

const app = express();
const metrics = new MetricsCollector();

const paymentApi = Blossam.create({
  name: 'payment-api',
  circuitBreaker: true,
  retry: 2,
  timeout: 3000,
});

app.get('/pay', async (_req, res) => {
  const start = Date.now();
  try {
    const data = await paymentApi.fetch('https://api.example.com/pay').then((r) => r.json());
    metrics.recordSuccess(Date.now() - start);
    res.json(data);
  } catch (err) {
    if (err instanceof CircuitOpenError) metrics.recordRejection();
    else metrics.recordFailure(Date.now() - start);
    res.status(503).json({ error: 'Unavailable' });
  }
});

app.get('/metrics', (_req, res) => {
  res.type('text/plain').send(formatPrometheusMetrics('payment-api', metrics.getSnapshot()));
});

app.listen(3000);
```

### Example Output

```text
blossam_requests_total{policy="payment-api"} 42
blossam_requests_success_total{policy="payment-api"} 40
blossam_requests_failure_total{policy="payment-api"} 1
blossam_requests_rejected_total{policy="payment-api"} 1
blossam_request_latency_avg_ms{policy="payment-api"} 34.5
```

## TypeScript Exports

- `formatPrometheusMetrics(policyName, snapshot)`
- `BlossamMetricsSnapshot`

See the [core Blossam README](https://github.com/sharmag44/blossam#readme) for full policy options.

## License

MIT
