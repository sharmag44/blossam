# @blossam/fastify

Fastify plugin adapter for [Blossam](https://www.npmjs.com/package/blossam).

Requires **Node.js 22+**.

## Install

```sh
npm install @blossam/fastify blossam fastify
```

## Real-Time Usage

Register a shared Blossam policy on your Fastify instance with `blossamFastifyPlugin`, then reuse it inside your route handlers:

```js
import Fastify from 'fastify';
import { Blossam } from 'blossam';
import { blossamFastifyPlugin } from '@blossam/fastify';

const fastify = Fastify({ logger: true });

const paymentApi = Blossam.create({
  name: 'payment-api',
  circuitBreaker: true,
  retry: 3,
  timeout: 3000,
  bulkhead: 20,
  fallback: () => ({ status: 'temporarily_unavailable', cached: true }),
});

await fastify.register(blossamFastifyPlugin, {
  executor: paymentApi,
  name: 'paymentApi', // defaults to 'blossam'
});

fastify.get('/orders/:id/payment', async (request) => {
  return fastify.paymentApi.execute(async (signal) => {
    const res = await fetch(`https://api.example.com/payments/${request.params.id}`, {
      signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  });
});

await fastify.listen({ port: 3000 });
```

## TypeScript Exports

- `blossamFastifyPlugin(instance, options)`
- `FastifyExecutor`
- `FastifyInstanceLike`

See the [core Blossam README](https://github.com/sharmag44/blossam#readme) for full policy options.

## License

MIT
